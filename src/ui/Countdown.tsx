import { createSignal, onCleanup, onMount, Show } from "solid-js";
import type { CountdownContent } from "../content/types";
import styles from "./Countdown.module.css";
import { computeCountdown, countdownView, millisecondsUntilNextMinute } from "./countdown";

type CountdownProps = {
  date: string;
  content: CountdownContent;
};

export default function Countdown(props: CountdownProps) {
  const [now, setNow] = createSignal(Date.now());
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }

    const delay = millisecondsUntilNextMinute(props.date, Date.now());
    if (delay === null) {
      return;
    }

    timer = setTimeout(() => {
      setNow(Date.now());
      schedule();
    }, delay);
  };

  const refresh = () => {
    setNow(Date.now());
    schedule();
  };

  onMount(() => {
    refresh();
    document.addEventListener("visibilitychange", refresh);
  });

  onCleanup(() => {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    document.removeEventListener("visibilitychange", refresh);
  });

  const view = () => countdownView(computeCountdown(props.date, now()), props.content);
  const upcoming = () => {
    const value = view();
    return value.state === "upcoming" ? value : undefined;
  };
  const completed = () => {
    const value = view();
    return value.state === "completed" ? value : undefined;
  };

  return (
    <>
      <Show when={upcoming()}>
        {(value) => (
          <dl class={styles.countdown}>
            <div class={styles.unit}>
              <dt class={styles.label}>{value().labels.days}</dt>
              <dd class={styles.value}>{value().days}</dd>
            </div>
            <div class={styles.unit}>
              <dt class={styles.label}>{value().labels.hours}</dt>
              <dd class={styles.value}>{value().hours}</dd>
            </div>
            <div class={styles.unit}>
              <dt class={styles.label}>{value().labels.minutes}</dt>
              <dd class={styles.value}>{value().minutes}</dd>
            </div>
          </dl>
        )}
      </Show>
      <Show when={completed()}>
        {(value) => <p class={styles.completed}>{value().completed}</p>}
      </Show>
    </>
  );
}
