import { cleanup, fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";
import LegalInfo from "./LegalInfo";

const pointer = (type: string, target: Element, pointerType = "mouse"): void => {
  const event = new Event(type, { bubbles: false });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  fireEvent(target, event);
};

afterEach(() => {
  cleanup();
});

describe("LegalInfo", () => {
  it("starts hidden and exposes a labelled trigger", () => {
    render(() => <LegalInfo language="es" />);

    const trigger = screen.getByRole("button", { name: /Información legal/ });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens on hover and closes when the pointer leaves", async () => {
    render(() => <LegalInfo language="es" />);
    const trigger = screen.getByRole("button", { name: /Información legal/ });
    const root = trigger.parentElement as HTMLElement;

    pointer("pointerenter", root);
    const dialog = screen.getByRole("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-controls")).toBe(dialog.id);
    expect(dialog.getAttribute("aria-modal")).toBe("false");
    expect(screen.getByRole("heading", { name: "Información legal" })).toBeTruthy();

    pointer("pointerleave", root);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("stays open across the gap between the trigger and the popover", async () => {
    render(() => <LegalInfo language="en" />);
    const trigger = screen.getByRole("button", { name: /Legal information/ });
    const root = trigger.parentElement as HTMLElement;

    pointer("pointerenter", root);
    expect(screen.getByRole("dialog")).toBeTruthy();

    pointer("pointerleave", root);
    pointer("pointerenter", root);
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("opens on keyboard focus and returns focus on Escape", () => {
    render(() => <LegalInfo language="es" />);
    const trigger = screen.getByRole("button", { name: /Información legal/ });

    trigger.focus();
    expect(screen.getByRole("dialog")).toBeTruthy();

    fireEvent.keyDown(trigger, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes a hover-opened panel with Escape and returns focus", () => {
    render(() => <LegalInfo language="en" />);
    const trigger = screen.getByRole("button", { name: /Legal information/ });
    const root = trigger.parentElement as HTMLElement;

    pointer("pointerenter", root);
    expect(screen.getByRole("dialog")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("opens and closes on click/tap", () => {
    render(() => <LegalInfo language="en" />);
    const trigger = screen.getByRole("button", { name: /Legal information/ });

    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(trigger);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps hover-open when clicked", () => {
    render(() => <LegalInfo language="en" />);
    const trigger = screen.getByRole("button", { name: /Legal information/ });
    const root = trigger.parentElement as HTMLElement;

    pointer("pointerenter", root);
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("closes outside and returns focus when it was inside the panel", () => {
    render(() => <LegalInfo language="en" />);
    const trigger = screen.getByRole("button", { name: /Legal information/ });

    trigger.focus();
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes with the explicit close button and returns focus", () => {
    render(() => <LegalInfo language="es" />);
    const trigger = screen.getByRole("button", { name: /Información legal/ });

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("contains the six points and no links", () => {
    render(() => <LegalInfo language="es" />);
    fireEvent.click(screen.getByRole("button", { name: /Información legal/ }));

    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelectorAll("li")).toHaveLength(6);
    expect(dialog.querySelectorAll("a")).toHaveLength(0);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});
