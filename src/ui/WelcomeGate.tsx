import type { Content, SupportedLanguage } from "../content/types";
import type { SceneStatus } from "../scene/status";
import { formatEventDate } from "./formatDate";
import type { UiStrings } from "./strings";
import styles from "./WelcomeGate.module.css";

type WelcomeGateProps = {
  content: Content;
  language: SupportedLanguage;
  strings: UiStrings;
  sceneStatus: SceneStatus;
  onEnter: () => void;
};

const sceneStatusMessage = (status: SceneStatus, strings: UiStrings): string => {
  if (status === "loading") {
    return strings.sceneLoading;
  }
  if (status === "ready") {
    return strings.sceneReady;
  }
  return strings.sceneFallback;
};

export default function WelcomeGate(props: WelcomeGateProps) {
  const names = () => props.content.couple.names.join(" & ");
  const date = () => formatEventDate(props.content.event.date, props.language);

  return (
    <main class={styles.screen} aria-labelledby="welcome-title">
      <div class={styles.content}>
        <p class={styles.kicker}>{props.strings.kicker}</p>
        <h1 class={styles.names} id="welcome-title">
          {names()}
        </h1>
        <p class={styles.date}>
          <time dateTime={props.content.event.date}>{date()}</time>
        </p>
        <button class={styles.enter} type="button" onClick={() => props.onEnter()}>
          {props.strings.enter}
        </button>
        <p class={styles.status} role="status" aria-live="polite">
          {sceneStatusMessage(props.sceneStatus, props.strings)}
        </p>
      </div>
    </main>
  );
}
