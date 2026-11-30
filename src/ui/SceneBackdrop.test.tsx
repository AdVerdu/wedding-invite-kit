import { render, screen } from "@solidjs/testing-library";
import { describe, expect, it } from "vitest";
import SceneBackdrop from "./SceneBackdrop";

describe("SceneBackdrop", () => {
  it("renders a static image when one is available", () => {
    const { container } = render(() => <SceneBackdrop image="/assets/garden.webp" />);

    expect(container.querySelector("img")?.getAttribute("src")).toBe("/assets/garden.webp");
    expect(container.querySelector("img")?.getAttribute("alt")).toBe("");
  });

  it("renders the CSS fallback when no image is available", () => {
    const { container } = render(() => <SceneBackdrop />);

    expect(container.querySelector("img")).toBeNull();
    expect(container.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
  });

  it("is decorative", () => {
    render(() => <SceneBackdrop image="/assets/garden.webp" />);

    expect(screen.queryByRole("img")).toBeNull();
  });
});
