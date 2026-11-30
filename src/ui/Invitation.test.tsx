import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fullYaml from "../content/__fixtures__/content.full.es.yaml?raw";
import { parseContentYaml } from "../content/parse";
import type { Content } from "../content/types";
import { validateContent } from "../content/validate";
import Invitation from "./Invitation";

const rsvpMocks = vi.hoisted(() => ({
  ensureTallyScript: vi.fn(async () => true),
  loadTallyEmbeds: vi.fn(() => true),
}));

vi.mock("../rsvp/script", () => ({
  ensureTallyScript: rsvpMocks.ensureTallyScript,
  loadTallyEmbeds: rsvpMocks.loadTallyEmbeds,
}));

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

const emptySections: Content = {
  ...fullContent,
  sections: [],
};

beforeEach(() => {
  rsvpMocks.ensureTallyScript.mockReset().mockResolvedValue(true);
  rsvpMocks.loadTallyEmbeds.mockReset().mockReturnValue(true);
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("Invitation", () => {
  it("renders the opening hero and focuses the invitation", () => {
    render(() => <Invitation content={emptySections} language="es" label="Invitación de boda" />);

    const main = screen.getByRole("main", { name: "Invitación de boda" });
    expect(screen.getByRole("heading", { name: "Ana & Luis" })).toBeTruthy();
    expect(screen.getByText("12 de junio de 2027, 17:00")).toBeTruthy();
    expect(main.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(main);
  });

  it("localizes the opening date", () => {
    render(() => <Invitation content={emptySections} language="en" label="Wedding invitation" />);

    expect(screen.getByText("12 June 2027, 17:00")).toBeTruthy();
    expect(screen.getByRole("main", { name: "Wedding invitation" })).toBeTruthy();
  });

  it("does not listen to scroll when tracking is off", () => {
    const onScrollProgress = vi.fn();
    const addEventListener = vi.spyOn(HTMLElement.prototype, "addEventListener");

    render(() => (
      <Invitation
        content={emptySections}
        language="es"
        label="Invitación de boda"
        scrollTracking={false}
        onScrollProgress={onScrollProgress}
      />
    ));

    expect(addEventListener.mock.calls.some(([type]) => type === "scroll")).toBe(false);
    expect(onScrollProgress).toHaveBeenCalledWith(0);
    addEventListener.mockRestore();
  });

  it("reports clamped scroll progress when tracking is on", () => {
    const onScrollProgress = vi.fn();

    render(() => (
      <Invitation
        content={emptySections}
        language="es"
        label="Invitación de boda"
        scrollTracking={true}
        onScrollProgress={onScrollProgress}
      />
    ));

    const main = screen.getByRole("main", { name: "Invitación de boda" });
    Object.defineProperties(main, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 500 },
      scrollTop: { configurable: true, value: 250, writable: true },
    });

    main.dispatchEvent(new Event("scroll"));

    expect(onScrollProgress).toHaveBeenLastCalledWith(0.5);
  });

  it("renders every section in YAML order", () => {
    render(() => <Invitation content={fullContent} language="es" label="Invitación de boda" />);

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
  });

  it("disables section numbers when the content flag is omitted", () => {
    const unnumbered: Content = { ...fullContent };
    delete unnumbered.sectionNumbers;

    const { container } = render(() => (
      <Invitation content={unnumbered} language="es" label="Invitación de boda" />
    ));

    expect(
      container.querySelector("[data-section-numbers]")?.getAttribute("data-section-numbers"),
    ).toBe("false");
  });

  it("enables section numbers only when the content opts in", () => {
    const { container } = render(() => (
      <Invitation content={fullContent} language="es" label="Invitación de boda" />
    ));

    expect(
      container.querySelector("[data-section-numbers]")?.getAttribute("data-section-numbers"),
    ).toBe("true");
  });

  it("renders the countdown below the date when configured", () => {
    render(() => <Invitation content={fullContent} language="es" label="Invitación de boda" />);

    const time = screen.getByText("12 de junio de 2027, 17:00").closest("time");
    const labels = screen.getByText("Días");
    const countdown = labels.closest("dl");

    expect(time).not.toBeNull();
    expect(countdown).not.toBeNull();
    expect(time?.compareDocumentPosition(countdown as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("renders no countdown when the content block is absent", () => {
    const withoutCountdown: Content = {
      ...fullContent,
      event: { date: fullContent.event.date },
    };

    render(() => (
      <Invitation content={withoutCountdown} language="es" label="Invitación de boda" />
    ));

    expect(screen.queryByText("Días")).toBeNull();
    expect(screen.queryByText("Gracias por acompañarnos")).toBeNull();
  });

  it("renders every generic block type", () => {
    render(() => <Invitation content={fullContent} language="es" label="Invitación de boda" />);

    expect(screen.getByText("Primer párrafo de ejemplo.")).toBeTruthy();
    expect(screen.getByText("Segundo párrafo de ejemplo.")).toBeTruthy();
    expect(screen.getByText("Texto de ejemplo para la sección de detalles.")).toBeTruthy();
    expect(screen.getByText("Ceremonia")).toBeTruthy();
    expect(screen.getByText("17:00")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mapa" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Web de ejemplo" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Correo de ejemplo" })).toBeTruthy();
    expect(screen.getByText("¿Código de vestimenta?")).toBeTruthy();
    expect(screen.getByText("Formal.")).toBeTruthy();
    expect(screen.getByText(/Sección de ejemplo para regalos/)).toBeTruthy();
  });

  it("renders the RSVP slot in its YAML position", () => {
    render(() => <Invitation content={fullContent} language="es" label="Invitación de boda" />);

    const slot = document.querySelector('[data-rsvp-slot="rsvp"]');
    expect(slot).not.toBeNull();
    expect(slot?.closest("section")?.id).toBe("rsvp");
    expect(document.querySelector("iframe")?.getAttribute("data-tally-src")).toBe(
      "https://tally.so/embed/examplefull",
    );
  });

  it("renders block text literally without raw HTML", () => {
    const rawContent: Content = {
      ...fullContent,
      sections: [
        {
          id: "raw",
          title: "Texto literal",
          blocks: [{ type: "text", text: "<b>no negrita</b>" }],
        },
      ],
    };

    render(() => <Invitation content={rawContent} language="es" label="Invitación de boda" />);

    expect(screen.getByText("<b>no negrita</b>")).toBeTruthy();
    expect(document.querySelector("b")).toBeNull();
  });

  it("renders the legal footer after the sections", () => {
    render(() => <Invitation content={fullContent} language="es" label="Invitación de boda" />);

    const footer = document.querySelector("footer");
    expect(footer).not.toBeNull();
    const trigger = screen.getByRole("button", { name: /Información legal/ });
    expect(footer?.contains(trigger)).toBe(true);
  });

  it("opens external links safely and keeps mailto in place", () => {
    render(() => <Invitation content={fullContent} language="es" label="Invitación de boda" />);

    const external = screen.getByRole("link", { name: "Web de ejemplo" });
    expect(external.getAttribute("target")).toBe("_blank");
    expect(external.getAttribute("rel")).toBe("noopener noreferrer");

    const mail = screen.getByRole("link", { name: "Correo de ejemplo" });
    expect(mail.getAttribute("target")).toBeNull();
    expect(mail.getAttribute("rel")).toBeNull();
  });
});
