import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { Content, SupportedLanguage } from "./content/types";
import type { LoaderErrorCode, LoaderResult } from "./secure/loader";

const content: Content = {
  version: 1,
  couple: {
    names: ["Ana", "Luis"],
  },
  event: {
    date: "2027-06-12T17:00:00+02:00",
  },
  sections: [],
};

const success = (language: SupportedLanguage = "es"): LoaderResult => ({
  ok: true,
  value: { content, language },
});

const failure = (code: LoaderErrorCode): LoaderResult => ({
  ok: false,
  errors: [{ code, message: "test error" }],
});

afterEach(() => {
  cleanup();
  document.title = "";
  document.documentElement.lang = "";
  globalThis.history.replaceState(null, "", "/");
});

describe("App", () => {
  it("shows only generic loading copy before content arrives", () => {
    const loadContent = vi.fn(() => new Promise<LoaderResult>(() => {}));

    render(() => <App loadContent={loadContent} />);

    expect(screen.getByText("Preparando la invitación")).toBeTruthy();
    expect(screen.queryByText("Ana & Luis")).toBeNull();
    expect(screen.queryByText("Nuestra historia")).toBeNull();
  });

  it("loads the welcome gate with names and the event wall time", async () => {
    const loadContent = vi.fn(async () => success());

    render(() => <App loadContent={loadContent} />);

    expect(await screen.findByRole("heading", { name: "Ana & Luis" })).toBeTruthy();
    expect(screen.getByText("Invitación de boda")).toBeTruthy();
    expect(screen.getByText("12 de junio de 2027, 17:00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeTruthy();
    expect(loadContent).toHaveBeenCalledWith({ language: "es" });
    expect(document.documentElement.lang).toBe("es");
    expect(document.title).toBe("Invitación de boda");
    expect(document.title).not.toContain("Ana");
    expect(screen.queryByText("Nuestra historia")).toBeNull();
  });

  it("enters the invitation experience with the opening hero", async () => {
    const loadContent = vi.fn(async () => success());

    render(() => <App loadContent={loadContent} />);
    await screen.findByRole("heading", { name: "Ana & Luis" });

    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    const main = screen.getByRole("main", { name: "Invitación de boda" });
    expect(main).toBeTruthy();
    expect(document.activeElement).toBe(main);
    expect(screen.getByRole("heading", { name: "Ana & Luis" })).toBeTruthy();
    expect(screen.getByText("12 de junio de 2027, 17:00")).toBeTruthy();
    expect(screen.queryByText("Nuestra historia")).toBeNull();
  });

  it("uses the requested language for copy and document language", async () => {
    globalThis.history.replaceState(null, "", "/?lang=en");
    const loadContent = vi.fn(async () => success("en"));

    render(() => <App loadContent={loadContent} />);

    expect(await screen.findByRole("heading", { name: "Ana & Luis" })).toBeTruthy();
    expect(screen.getByText("Wedding invitation")).toBeTruthy();
    expect(screen.getByText("12 June 2027, 17:00")).toBeTruthy();
    expect(loadContent).toHaveBeenCalledWith({ language: "en" });
    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toBe("Wedding invitation");
  });

  it("shows a generic unauthorized screen without retry", async () => {
    const loadContent = vi.fn(async () => failure("unauthorized"));

    render(() => <App loadContent={loadContent} />);

    expect(await screen.findByRole("heading", { name: "Este enlace no es válido" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
    expect(screen.queryByText("Ana & Luis")).toBeNull();
  });

  it("maps recoverable failures to the unavailable screen and retries", async () => {
    const loadContent = vi
      .fn<() => Promise<LoaderResult>>()
      .mockResolvedValueOnce(failure("invalid_content"))
      .mockResolvedValueOnce(success());

    render(() => <App loadContent={loadContent} />);

    expect(
      await screen.findByRole("heading", { name: "La invitación no está disponible" }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(await screen.findByRole("heading", { name: "Ana & Luis" })).toBeTruthy();
    expect(loadContent).toHaveBeenCalledTimes(2);
  });

  it("maps unexpected loader exceptions to a recoverable error", async () => {
    const loadContent = vi.fn(async () => {
      throw new Error("network");
    });

    render(() => <App loadContent={loadContent} />);

    expect(
      await screen.findByRole("heading", { name: "La invitación no está disponible" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });
});
