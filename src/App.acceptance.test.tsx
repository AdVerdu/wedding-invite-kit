import { cleanup, fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import fullYaml from "./content/__fixtures__/content.full.es.yaml?raw";
import { parseContentYaml } from "./content/parse";
import { isRsvpSection } from "./content/sections";
import type { Content } from "./content/types";
import { validateContent } from "./content/validate";
import { RSVP_NAMES_STORAGE_KEY } from "./rsvp/session";
import styles from "./scene/SplatScene.module.css";
import type { SplatViewerHandle } from "./scene/splat";
import type { LoaderErrorCode, LoaderResult } from "./secure/loader";

const mocks = vi.hoisted(() => ({
  capabilities: {
    webgl: true,
    saveData: false,
    canRender3d: true,
    quality: "high",
    pixelRatioCap: 1.5,
    renderScale: 1,
  },
  createSplatViewer: vi.fn(),
  sceneAssets: {
    splat: "/test/welcome.splat",
    image: "/test/welcome-2d.webp",
    config: {},
  } as { splat?: string; image?: string; config?: unknown },
}));

vi.mock("./scene/assets", () => ({
  sceneAssets: mocks.sceneAssets,
}));

vi.mock("./scene/capabilities", () => ({
  getSceneCapabilities: () => mocks.capabilities,
  isSaveDataEnabled: () => mocks.capabilities.saveData,
}));

vi.mock("./scene/splat", () => ({
  createSplatViewer: mocks.createSplatViewer,
}));

const rsvpMocks = vi.hoisted(() => ({
  ensureTallyScript: vi.fn(async () => true),
  loadTallyEmbeds: vi.fn(() => true),
}));

vi.mock("./rsvp/script", () => ({
  ensureTallyScript: rsvpMocks.ensureTallyScript,
  loadTallyEmbeds: rsvpMocks.loadTallyEmbeds,
}));

type CreateOptions = {
  container: HTMLElement;
  onContextLost?: () => void;
};

const content: Content = {
  version: 1,
  couple: { names: ["Ana", "Luis"] },
  event: { date: "2027-06-12T17:00:00+02:00" },
  sections: [],
};

const loadFullContent = (): Content => {
  const parsed = parseContentYaml(fullYaml);
  if (!parsed.ok) {
    throw new Error("The full fixture did not parse.");
  }
  const validated = validateContent(parsed.value);
  if (!validated.ok) {
    throw new Error("The full fixture did not validate.");
  }
  return validated.value;
};

const fullContent = loadFullContent();

const withoutRsvpForm = (source: Content): Content => ({
  ...source,
  sections: source.sections.map((section) =>
    isRsvpSection(section) ? { id: section.id, type: "rsvp", title: "RSVP" } : section,
  ),
});

const success: LoaderResult = { ok: true, value: { content, language: "es" } };
const fullSuccess: LoaderResult = {
  ok: true,
  value: { content: fullContent, language: "es" },
};

const unavailableEnSuccess: LoaderResult = {
  ok: true,
  value: { content: withoutRsvpForm(fullContent), language: "en" },
};

const failure = (code: LoaderErrorCode): LoaderResult => ({
  ok: false,
  errors: [{ code, message: "test error" }],
});

const makeHandle = (): SplatViewerHandle => ({
  camera: {} as SplatViewerHandle["camera"],
  renderer: {} as SplatViewerHandle["renderer"],
  setPaused: vi.fn(),
  setMotion: vi.fn(),
  setScroll: vi.fn(),
  dispose: vi.fn(async () => {}),
});

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const sceneElement = (options: CreateOptions | undefined) => options?.container;

beforeEach(() => {
  mocks.capabilities = {
    webgl: true,
    saveData: false,
    canRender3d: true,
    quality: "high",
    pixelRatioCap: 1.5,
    renderScale: 1,
  };
  mocks.sceneAssets.splat = "/test/welcome.splat";
  mocks.sceneAssets.image = "/test/welcome-2d.webp";
  mocks.sceneAssets.config = {};
  mocks.createSplatViewer.mockReset();
  mocks.createSplatViewer.mockResolvedValue(makeHandle());
  rsvpMocks.ensureTallyScript.mockReset().mockResolvedValue(true);
  rsvpMocks.loadTallyEmbeds.mockReset().mockReturnValue(true);
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  document.title = "";
  document.documentElement.lang = "";
  globalThis.history.replaceState(null, "", "/");
});

describe("F4 acceptance", () => {
  it("preloads hidden 3D and crossfades after Enter when ready", async () => {
    const pending = deferred<SplatViewerHandle>();
    let captured: CreateOptions | undefined;
    mocks.createSplatViewer.mockImplementation((options: CreateOptions) => {
      captured = options;
      return pending.promise;
    });

    render(() => <App loadContent={vi.fn(async () => success)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());

    const scene = sceneElement(captured);
    expect(scene?.classList.contains(styles.visible ?? "")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("main", { name: "Invitación de boda" })).toBeTruthy();
    expect(scene?.classList.contains(styles.visible ?? "")).toBe(false);

    pending.resolve(makeHandle());

    await waitFor(() => expect(scene?.classList.contains(styles.visible ?? "")).toBe(true));
  });

  it("keeps the 2D image until Enter, then unloads it and restores it on context loss", async () => {
    const pending = deferred<SplatViewerHandle>();
    let captured: CreateOptions | undefined;
    mocks.createSplatViewer.mockImplementation((options: CreateOptions) => {
      captured = options;
      return pending.promise;
    });

    render(() => <App loadContent={vi.fn(async () => success)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());

    pending.resolve(makeHandle());
    await screen.findByText("Experiencia lista");
    expect(document.querySelector("img")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await screen.findByRole("main", { name: "Invitación de boda" });
    await waitFor(() => expect(document.querySelector("img")).toBeNull(), { timeout: 2000 });

    captured?.onContextLost?.();

    await waitFor(() => expect(document.querySelector("img")).not.toBeNull());
  });

  it("stays on the CSS/2D background when WebGL is unavailable", async () => {
    mocks.capabilities = {
      webgl: false,
      saveData: false,
      canRender3d: false,
      quality: "fallback",
      pixelRatioCap: 1,
      renderScale: 1,
    };

    render(() => <App loadContent={vi.fn(async () => success)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    await waitFor(() => expect(screen.getByText("Fondo clásico")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("main", { name: "Invitación de boda" })).toBeTruthy();
    expect(mocks.createSplatViewer).not.toHaveBeenCalled();
  });

  it("uses only the CSS backdrop when the 2D and 3D assets are absent", async () => {
    delete mocks.sceneAssets.splat;
    delete mocks.sceneAssets.image;
    delete mocks.sceneAssets.config;

    render(() => <App loadContent={vi.fn(async () => success)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    await waitFor(() => expect(screen.getByText("Fondo clásico")).toBeTruthy());

    expect(document.querySelector("img")).toBeNull();
    expect(mocks.createSplatViewer).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("main", { name: "Invitación de boda" })).toBeTruthy();
  });

  it("keeps the fallback when the 3D viewer fails", async () => {
    const pending = deferred<SplatViewerHandle>();
    mocks.createSplatViewer.mockReturnValue(pending.promise);

    render(() => <App loadContent={vi.fn(async () => success)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());

    pending.reject(new Error("load failed"));

    await waitFor(() => expect(screen.getByText("Fondo clásico")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("main", { name: "Invitación de boda" })).toBeTruthy();
  });

  it("does not render names or scene assets on unauthorized", async () => {
    render(() => <App loadContent={vi.fn(async () => failure("unauthorized"))} />);

    expect(await screen.findByRole("heading", { name: "Este enlace no es válido" })).toBeTruthy();
    expect(screen.queryByText("Ana & Luis")).toBeNull();
    expect(mocks.createSplatViewer).not.toHaveBeenCalled();
    expect(document.title).not.toContain("Ana");
    expect(document.title).not.toContain("Luis");
  });

  it("retries recoverable failures before loading the welcome gate", async () => {
    const loadContent = vi
      .fn<() => Promise<LoaderResult>>()
      .mockResolvedValueOnce(failure("content_unavailable"))
      .mockResolvedValueOnce(success);

    render(() => <App loadContent={loadContent} />);
    expect(
      await screen.findByRole("heading", { name: "La invitación no está disponible" }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByRole("heading", { name: "Ana & Luis" })).toBeTruthy();
    expect(loadContent).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(mocks.createSplatViewer).toHaveBeenCalled());
  });
});

describe("F5 acceptance", () => {
  it("enters the full invitation over the ready scene", async () => {
    render(() => <App loadContent={vi.fn(async () => fullSuccess)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    await waitFor(() => expect(screen.getByText("Experiencia lista")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    const main = await screen.findByRole("main", { name: "Invitación de boda" });
    expect(document.activeElement).toBe(main);
    expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Ana & Luis" })).toBeTruthy();
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent),
    ).toEqual([
      "Nuestra historia",
      "Detalles",
      "Plan",
      "Enlaces",
      "Confirma tu asistencia",
      "Preguntas frecuentes",
      "Regalos",
    ]);
    expect(document.querySelector('[data-rsvp-slot="rsvp"]')).not.toBeNull();
    expect(document.querySelector("iframe")?.getAttribute("data-tally-src")).toBe(
      "https://tally.so/embed/examplefull",
    );
  });

  it("keeps lists, FAQ, and safe links semantic", async () => {
    render(() => <App loadContent={vi.fn(async () => fullSuccess)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await screen.findByRole("main", { name: "Invitación de boda" });

    expect(screen.getAllByRole("list").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("¿Código de vestimenta?")).toBeTruthy();
    expect(screen.getByText("Formal.")).toBeTruthy();

    const external = screen.getByRole("link", { name: "Web de ejemplo" });
    expect(external.getAttribute("target")).toBe("_blank");
    expect(external.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("forwards invitation scroll progress to the ready viewer", async () => {
    const handle = makeHandle();
    mocks.createSplatViewer.mockResolvedValue(handle);

    render(() => <App loadContent={vi.fn(async () => fullSuccess)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    await waitFor(() => expect(screen.getByText("Experiencia lista")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    const main = await screen.findByRole("main", { name: "Invitación de boda" });
    await waitFor(() => expect(handle.setScroll).toHaveBeenCalledWith(0));
    vi.mocked(handle.setScroll).mockClear();

    Object.defineProperties(main, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 500 },
      scrollTop: { configurable: true, value: 250, writable: true },
    });
    fireEvent.scroll(main);

    await waitFor(() => expect(handle.setScroll).toHaveBeenCalledWith(0.5));
  });

  it("keeps scroll tracking off under reduced motion", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    const handle = makeHandle();
    mocks.createSplatViewer.mockResolvedValue(handle);

    render(() => <App loadContent={vi.fn(async () => fullSuccess)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    await waitFor(() => expect(screen.getByText("Experiencia lista")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    const main = await screen.findByRole("main", { name: "Invitación de boda" });
    await waitFor(() => expect(handle.setScroll).toHaveBeenCalledWith(0));
    vi.mocked(handle.setScroll).mockClear();

    Object.defineProperties(main, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 500 },
      scrollTop: { configurable: true, value: 250, writable: true },
    });
    fireEvent.scroll(main);

    expect(handle.setScroll).not.toHaveBeenCalled();
  });
});

describe("F6 acceptance", () => {
  const enter = async (): Promise<void> => {
    render(() => <App loadContent={vi.fn(async () => fullSuccess)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await screen.findByRole("main", { name: "Invitación de boda" });
  };

  const submitTally = (
    name: string,
    formId = "examplefull",
    fieldId = "field_full",
    attendance = "Yes, with pleasure!",
  ): void => {
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: "https://tally.so",
        data: JSON.stringify({
          event: "Tally.FormSubmitted",
          payload: {
            formId,
            fields: [
              { id: fieldId, answer: { value: name } },
              { id: "field_attendance", answer: { value: attendance } },
            ],
          },
        }),
      }),
    );
  };

  it("does not request Tally before Enter", async () => {
    render(() => <App loadContent={vi.fn(async () => fullSuccess)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });

    expect(rsvpMocks.ensureTallyScript).not.toHaveBeenCalled();
  });

  it("renders one ES Tally iframe in the RSVP slot", async () => {
    await enter();

    const slot = document.querySelector('[data-rsvp-slot="rsvp"]');
    const iframe = slot?.querySelector("iframe");
    expect(iframe?.getAttribute("data-tally-src")).toBe("https://tally.so/embed/examplefull");
    expect(document.querySelectorAll("iframe")).toHaveLength(1);
    expect(rsvpMocks.ensureTallyScript).toHaveBeenCalledTimes(1);
  });

  it("confirms a named submission and lets the guest add another person", async () => {
    await enter();

    submitTally("  Alex  ");
    expect(await screen.findByText("¡Qué alegría, Alex! Nos vemos en la boda. 🥂")).toBeTruthy();
    expect(screen.getByText("Alex")).toBeTruthy();
    expect(sessionStorage.getItem(RSVP_NAMES_STORAGE_KEY)).toBe(JSON.stringify(["Alex"]));
    expect(document.querySelectorAll("iframe")).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Añadir otra persona" }));
    await waitFor(() => expect(document.querySelectorAll("iframe")).toHaveLength(1));

    submitTally("Sam");
    expect(await screen.findByText("¡Qué alegría, Sam! Nos vemos en la boda. 🥂")).toBeTruthy();
    expect(screen.getByText("Alex")).toBeTruthy();
    expect(screen.getByText("Sam")).toBeTruthy();
    expect(sessionStorage.getItem(RSVP_NAMES_STORAGE_KEY)).toBe(JSON.stringify(["Alex", "Sam"]));
  });

  it("shows the declined message and does not add the name", async () => {
    await enter();

    submitTally("Sam", "examplefull", "field_full", "Regretfully decline");

    expect(
      await screen.findByText("Te echaremos de menos, Sam. Gracias por avisarnos. 🤍"),
    ).toBeTruthy();
    expect(screen.queryByText("Nombres confirmados en esta sesión")).toBeNull();
    expect(sessionStorage.getItem(RSVP_NAMES_STORAGE_KEY)).toBeNull();
  });

  it("shows the localized unavailable state without loading Tally for EN", async () => {
    render(() => <App loadContent={vi.fn(async () => unavailableEnSuccess)} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });
    fireEvent.click(screen.getByRole("button", { name: "Enter" }));
    await screen.findByRole("main", { name: "Wedding invitation" });

    expect(screen.getByRole("status").textContent).toBe("The Tally form is not available for en.");
    expect(document.querySelectorAll("iframe")).toHaveLength(0);
    expect(rsvpMocks.ensureTallyScript).not.toHaveBeenCalled();
  });

  it("shows a safe fallback link when the Tally script fails", async () => {
    rsvpMocks.ensureTallyScript.mockResolvedValue(false);
    await enter();

    const link = await screen.findByRole("link", { name: "Abrir el formulario en Tally" });
    expect(link.getAttribute("href")).toBe("https://tally.so/embed/examplefull");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(document.querySelectorAll("iframe")).toHaveLength(0);
  });

  it("opens the legal footer popover and closes it with Escape", async () => {
    await enter();

    const trigger = screen.getByRole("button", { name: /Información legal/ });
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelectorAll("li")).toHaveLength(6);
    expect(dialog.querySelectorAll("a")).toHaveLength(0);

    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
