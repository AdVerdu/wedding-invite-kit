import type { CountdownContent, CountdownLabels } from "../content/types";

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export type CountdownState = "upcoming" | "completed" | "unavailable";

export type CountdownBreakdown = {
  days: number;
  hours: number;
  minutes: number;
};

export type Countdown = {
  state: CountdownState;
  remainingMs: number;
  breakdown: CountdownBreakdown;
};

export type CountdownView =
  | {
      state: "upcoming";
      days: number;
      hours: number;
      minutes: number;
      labels: CountdownLabels;
    }
  | { state: "completed"; completed: string }
  | { state: "unavailable" };

const EMPTY_BREAKDOWN: CountdownBreakdown = { days: 0, hours: 0, minutes: 0 };

export function computeCountdown(date: string, now: number): Countdown {
  const target = Date.parse(date);
  if (!Number.isFinite(target) || !Number.isFinite(now)) {
    return { state: "unavailable", remainingMs: 0, breakdown: EMPTY_BREAKDOWN };
  }

  const remainingMs = Math.max(0, target - now);
  if (remainingMs === 0) {
    return { state: "completed", remainingMs: 0, breakdown: EMPTY_BREAKDOWN };
  }

  return {
    state: "upcoming",
    remainingMs,
    breakdown: {
      days: Math.floor(remainingMs / DAY_MS),
      hours: Math.floor((remainingMs % DAY_MS) / HOUR_MS),
      minutes: Math.floor((remainingMs % HOUR_MS) / MINUTE_MS),
    },
  };
}

export function millisecondsUntilNextMinute(date: string, now: number): number | null {
  const target = Date.parse(date);
  if (!Number.isFinite(target) || !Number.isFinite(now)) {
    return null;
  }

  const remainingMs = target - now;
  if (remainingMs <= 0) {
    return null;
  }

  const remainder = remainingMs % MINUTE_MS;
  return remainder === 0 ? MINUTE_MS : remainder;
}

export function countdownView(countdown: Countdown, content: CountdownContent): CountdownView {
  if (countdown.state === "unavailable") {
    return { state: "unavailable" };
  }
  if (countdown.state === "completed") {
    return { state: "completed", completed: content.completed };
  }
  return {
    state: "upcoming",
    ...countdown.breakdown,
    labels: content.labels,
  };
}
