import { Show } from "solid-js";
import styles from "./ErrorScreen.module.css";

type ErrorScreenProps = {
  message: string;
  retry?: string;
  onRetry?: () => void;
};

export default function ErrorScreen(props: ErrorScreenProps) {
  return (
    <main class={styles.screen}>
      <h1 class={styles.message}>{props.message}</h1>
      <Show when={props.retry && props.onRetry}>
        <button class={styles.retry} type="button" onClick={() => props.onRetry?.()}>
          {props.retry}
        </button>
      </Show>
    </main>
  );
}
