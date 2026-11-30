import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import AudioControl from "./AudioControl";

afterEach(cleanup);

describe("AudioControl", () => {
  it("renders a localized mute action and toggles state", () => {
    const [muted, setMuted] = createSignal(false);
    const onToggle = vi.fn(() => setMuted((value) => !value));

    render(() => (
      <AudioControl language="es" muted={muted()} supported={true} onToggle={onToggle} />
    ));

    const button = screen.getByRole("button", { name: "Silenciar música" });
    expect(button.tagName).toBe("BUTTON");
    expect(button.className).not.toBe("");
    expect(button.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");

    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Activar música" })).toBeTruthy();
  });

  it("uses English labels", () => {
    render(() => (
      <AudioControl language="en" muted={false} supported={true} onToggle={() => undefined} />
    ));

    expect(screen.getByRole("button", { name: "Mute music" })).toBeTruthy();
  });

  it("shows the unmute action for a muted guest", () => {
    render(() => (
      <AudioControl language="es" muted={true} supported={true} onToggle={() => undefined} />
    ));

    const button = screen.getByRole("button", { name: "Activar música" });
    expect(button.getAttribute("title")).toBe("Activar música");
  });

  it("is absent when audio is unsupported", () => {
    render(() => (
      <AudioControl language="es" muted={false} supported={false} onToggle={() => undefined} />
    ));

    expect(screen.queryByRole("button")).toBeNull();
  });
});
