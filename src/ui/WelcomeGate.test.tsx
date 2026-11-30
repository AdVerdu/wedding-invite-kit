import { fireEvent, render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";
import type { Content } from "../content/types";
import { getUiStrings } from "./strings";
import WelcomeGate from "./WelcomeGate";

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

describe("WelcomeGate", () => {
  it("shows the kicker, names, wall-time date, and scene status", () => {
    render(() => (
      <WelcomeGate
        content={content}
        language="es"
        strings={getUiStrings("es")}
        sceneStatus="loading"
        onEnter={() => {}}
      />
    ));

    expect(screen.getByRole("main", { name: "Ana & Luis" })).toBeTruthy();
    expect(screen.getByText("Invitación de boda")).toBeTruthy();
    expect(screen.getByText("12 de junio de 2027, 17:00")).toBeTruthy();
    expect(screen.getByText("Mejor experiencia en camino…")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeTruthy();
  });

  it("calls onEnter from the Enter button", () => {
    const onEnter = vi.fn();

    render(() => (
      <WelcomeGate
        content={content}
        language="en"
        strings={getUiStrings("en")}
        sceneStatus="ready"
        onEnter={onEnter}
      />
    ));

    fireEvent.click(screen.getByRole("button", { name: "Enter" }));

    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Experience ready")).toBeTruthy();
  });

  it("keeps the raw event date in the time element", () => {
    const { container } = render(() => (
      <WelcomeGate
        content={content}
        language="es"
        strings={getUiStrings("es")}
        sceneStatus="fallback"
        onEnter={() => {}}
      />
    ));

    expect(container.querySelector("time")?.getAttribute("datetime")).toBe(
      "2027-06-12T17:00:00+02:00",
    );
    expect(screen.getByText("Fondo clásico")).toBeTruthy();
  });
});
