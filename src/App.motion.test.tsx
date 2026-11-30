import { cleanup, fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { Content } from "./content/types";
import type { LoaderResult } from "./secure/loader";

const mocks = vi.hoisted(() => ({
  requestGyroPermission: vi.fn(async () => "granted" as const),
  flags: { reduced: false, fine: false },
}));

vi.mock("./scene/assets", () => ({
  sceneAssets: { splat: "/assets/welcome.splat" },
}));

vi.mock("./scene/SplatScene", () => ({
  default: () => null,
}));

vi.mock("./scene/gyro", () => ({
  requestGyroPermission: mocks.requestGyroPermission,
}));

vi.mock("./scene/motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./scene/motion")>();
  return {
    ...actual,
    hasFinePointer: () => mocks.flags.fine,
    prefersReducedMotion: () => mocks.flags.reduced,
  };
});

const content: Content = {
  version: 1,
  couple: { names: ["Ana", "Luis"] },
  event: { date: "2027-06-12T17:00:00+02:00" },
  sections: [],
};

const success: LoaderResult = {
  ok: true,
  value: { content, language: "es" },
};

const renderWelcome = async () => {
  const loadContent = vi.fn(async () => success);
  render(() => <App loadContent={loadContent} />);
  await screen.findByRole("heading", { name: "Ana & Luis" });
  return screen.getByRole("button", { name: "Entrar" });
};

beforeEach(() => {
  mocks.flags.reduced = false;
  mocks.flags.fine = false;
  mocks.requestGyroPermission.mockClear();
  mocks.requestGyroPermission.mockResolvedValue("granted");
});

afterEach(() => {
  cleanup();
  document.title = "";
  document.documentElement.lang = "";
  globalThis.history.replaceState(null, "", "/");
});

describe("App motion", () => {
  it("requests gyro permission once on Enter for coarse pointers", async () => {
    const button = await renderWelcome();

    fireEvent.click(button);
    fireEvent.click(button);

    await waitFor(() => expect(mocks.requestGyroPermission).toHaveBeenCalledTimes(1));
  });

  it("skips gyro permission when reduced motion is enabled", async () => {
    mocks.flags.reduced = true;
    const button = await renderWelcome();

    fireEvent.click(button);

    expect(await screen.findByRole("main", { name: "Invitación de boda" })).toBeTruthy();
    expect(mocks.requestGyroPermission).not.toHaveBeenCalled();
  });

  it("skips gyro permission for fine pointers", async () => {
    mocks.flags.fine = true;
    const button = await renderWelcome();

    fireEvent.click(button);

    expect(await screen.findByRole("main", { name: "Invitación de boda" })).toBeTruthy();
    expect(mocks.requestGyroPermission).not.toHaveBeenCalled();
  });

  it("moves focus to the experience region", async () => {
    const button = await renderWelcome();

    fireEvent.click(button);

    const main = await screen.findByRole("main", { name: "Invitación de boda" });
    await waitFor(() => expect(document.activeElement).toBe(main));
  });
});
