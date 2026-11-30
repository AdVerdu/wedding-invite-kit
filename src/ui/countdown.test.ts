import { describe, expect, it } from "vitest";
import type { CountdownContent } from "../content/types";
import { computeCountdown, countdownView, millisecondsUntilNextMinute } from "./countdown";

const TARGET = "2027-06-12T17:00:00+02:00";
const TARGET_MS = Date.parse(TARGET);
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

const content: CountdownContent = {
  labels: { days: "Días", hours: "Horas", minutes: "Minutos" },
  completed: "Gracias por acompañarnos",
};

describe("computeCountdown", () => {
  it("computes days, hours, and minutes from the absolute target", () => {
    const now = TARGET_MS - (2 * DAY + 3 * HOUR + 4 * MINUTE);

    expect(computeCountdown(TARGET, now)).toEqual({
      state: "upcoming",
      remainingMs: 2 * DAY + 3 * HOUR + 4 * MINUTE,
      breakdown: { days: 2, hours: 3, minutes: 4 },
    });
  });

  it("keeps counting through the event day until the start instant", () => {
    const now = TARGET_MS - 5 * MINUTE;

    expect(computeCountdown(TARGET, now)).toMatchObject({
      state: "upcoming",
      breakdown: { days: 0, hours: 0, minutes: 5 },
    });
  });

  it("completes at and after the start instant without negative values", () => {
    expect(computeCountdown(TARGET, TARGET_MS)).toEqual({
      state: "completed",
      remainingMs: 0,
      breakdown: { days: 0, hours: 0, minutes: 0 },
    });
    expect(computeCountdown(TARGET, TARGET_MS + 10 * DAY)).toEqual({
      state: "completed",
      remainingMs: 0,
      breakdown: { days: 0, hours: 0, minutes: 0 },
    });
  });

  it("crosses hour, day, month, and year boundaries", () => {
    const target = "2028-01-01T00:15:00+01:00";
    const now = Date.parse("2027-12-31T22:30:00+01:00");

    expect(computeCountdown(target, now)).toMatchObject({
      state: "upcoming",
      breakdown: { days: 0, hours: 1, minutes: 45 },
    });
  });

  it("uses the offset as an absolute instant", () => {
    const target = "2027-06-12T17:00:00+02:00";
    const sameInstant = "2027-06-12T15:00:00Z";

    expect(computeCountdown(target, Date.parse(sameInstant))).toMatchObject({
      state: "completed",
    });
  });

  it("returns unavailable for malformed input", () => {
    expect(computeCountdown("not-a-date", 0)).toEqual({
      state: "unavailable",
      remainingMs: 0,
      breakdown: { days: 0, hours: 0, minutes: 0 },
    });
    expect(computeCountdown(TARGET, Number.NaN)).toMatchObject({ state: "unavailable" });
  });
});

describe("millisecondsUntilNextMinute", () => {
  it("aligns the next tick to the target's minute boundary", () => {
    expect(millisecondsUntilNextMinute(TARGET, TARGET_MS - 2 * MINUTE - 30_000)).toBe(30_000);
    expect(millisecondsUntilNextMinute(TARGET, TARGET_MS - 2 * MINUTE)).toBe(MINUTE);
    expect(millisecondsUntilNextMinute(TARGET, TARGET_MS - 30_000)).toBe(30_000);
  });

  it("stops scheduling at or after the target", () => {
    expect(millisecondsUntilNextMinute(TARGET, TARGET_MS)).toBeNull();
    expect(millisecondsUntilNextMinute(TARGET, TARGET_MS + MINUTE)).toBeNull();
  });

  it("returns null for malformed input", () => {
    expect(millisecondsUntilNextMinute("not-a-date", 0)).toBeNull();
    expect(millisecondsUntilNextMinute(TARGET, Number.NaN)).toBeNull();
  });
});

describe("countdownView", () => {
  it("passes the content labels through while upcoming", () => {
    const view = countdownView(computeCountdown(TARGET, TARGET_MS - 2 * DAY), content);

    expect(view).toEqual({
      state: "upcoming",
      days: 2,
      hours: 0,
      minutes: 0,
      labels: content.labels,
    });
  });

  it("uses the content completed message without hardcoded copy", () => {
    const view = countdownView(computeCountdown(TARGET, TARGET_MS), {
      labels: { days: "A", hours: "B", minutes: "C" },
      completed: "Adiós",
    });

    expect(view).toEqual({ state: "completed", completed: "Adiós" });
  });

  it("keeps the unavailable state", () => {
    expect(countdownView(computeCountdown("not-a-date", 0), content)).toEqual({
      state: "unavailable",
    });
  });
});
