import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CountdownContent } from "../content/types";
import Countdown from "./Countdown";

const TARGET = "2027-06-12T17:00:00+02:00";
const TARGET_MS = Date.parse(TARGET);
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

const content: CountdownContent = {
  labels: { days: "Días", hours: "Horas", minutes: "Minutos" },
  completed: "Gracias por acompañarnos",
};

const setNow = (now: number) => {
  vi.setSystemTime(new Date(now));
};

beforeEach(() => {
  vi.useFakeTimers();
  setNow(TARGET_MS - (2 * DAY + 3 * HOUR + 4 * MINUTE));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Countdown", () => {
  it("renders content labels and values while upcoming", () => {
    render(() => <Countdown date={TARGET} content={content} />);

    expect(screen.getByText("Días")).toBeTruthy();
    expect(screen.getByText("Horas")).toBeTruthy();
    expect(screen.getByText("Minutos")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
  });

  it("updates on the aligned minute boundary", () => {
    render(() => <Countdown date={TARGET} content={content} />);

    vi.advanceTimersByTime(MINUTE);

    const minutes = screen.getByText("Minutos").parentElement?.querySelector("dd");
    expect(minutes?.textContent).toBe("3");
    expect(screen.queryByText("4")).toBeNull();
  });

  it("shows the content completed message at the start instant", () => {
    setNow(TARGET_MS - 30_000);
    render(() => <Countdown date={TARGET} content={content} />);

    vi.advanceTimersByTime(30_000);

    expect(screen.getByText("Gracias por acompañarnos")).toBeTruthy();
    expect(screen.queryByText("Días")).toBeNull();
  });

  it("recomputes from the absolute time after the tab becomes visible", () => {
    render(() => <Countdown date={TARGET} content={content} />);

    setNow(TARGET_MS - DAY);
    document.dispatchEvent(new Event("visibilitychange"));

    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.queryByText("2")).toBeNull();
  });

  it("uses the provided copy without hardcoded text", () => {
    setNow(TARGET_MS - 1);
    render(() => (
      <Countdown
        date={TARGET}
        content={{
          labels: { days: "AAA", hours: "BBB", minutes: "CCC" },
          completed: "ZZZ",
        }}
      />
    ));

    expect(screen.getByText("AAA")).toBeTruthy();
    expect(screen.getByText("BBB")).toBeTruthy();
    expect(screen.getByText("CCC")).toBeTruthy();

    vi.advanceTimersByTime(1);
    expect(screen.getByText("ZZZ")).toBeTruthy();
  });

  it("renders nothing for a malformed date", () => {
    const { container } = render(() => <Countdown date="not-a-date" content={content} />);

    expect(container.textContent).toBe("");
  });

  it("clears the timer on unmount", () => {
    const { unmount } = render(() => <Countdown date={TARGET} content={content} />);

    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
