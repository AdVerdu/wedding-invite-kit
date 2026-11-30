import { Show } from "solid-js";
import type { SupportedLanguage } from "../content/types";
import styles from "./AudioControl.module.css";
import { getUiStrings } from "./strings";

type AudioControlProps = {
  language: SupportedLanguage;
  muted: boolean;
  supported: boolean;
  onToggle: () => void;
};

export default function AudioControl(props: AudioControlProps) {
  const strings = () => getUiStrings(props.language);
  const label = () => (props.muted ? strings().audioUnmute : strings().audioMute);

  return (
    <Show when={props.supported}>
      <button
        type="button"
        class={styles.control}
        aria-label={label()}
        title={label()}
        onClick={props.onToggle}
      >
        <svg class={styles.icon} viewBox="0 0 24 24" aria-hidden="true" fill="none">
          <path d="M4 9h4l5-4v14l-5-4H4V9Z" fill="currentColor" />
          <Show
            when={props.muted}
            fallback={
              <>
                <path
                  d="M16 8.5a5 5 0 0 1 0 7"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                />
                <path
                  d="M18.5 6a8.5 8.5 0 0 1 0 12"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                />
              </>
            }
          >
            <path
              d="m16 9 5 6m0-6-5 6"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </Show>
        </svg>
      </button>
    </Show>
  );
}
