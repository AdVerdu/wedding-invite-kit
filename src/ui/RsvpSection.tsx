import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { isConfiguredRsvpSection } from "../content/sections";
import type {
  ConfiguredRsvpSection,
  RsvpSection as RsvpSectionData,
  SupportedLanguage,
} from "../content/types";
import { tallyFormId } from "../content/url";
import { type TallyAttendance, tallyAttendanceFromEvent, tallyNameFromEvent } from "../rsvp/events";
import { ensureTallyScript, loadTallyEmbeds } from "../rsvp/script";
import {
  appendRsvpName,
  getSessionStorage,
  type RsvpStorage,
  readRsvpNames,
} from "../rsvp/session";
import styles from "./RsvpSection.module.css";
import { formatUiString, getUiStrings } from "./strings";

type RsvpSectionProps = {
  section: RsvpSectionData;
  language: SupportedLanguage;
};

type ScriptState = "idle" | "loading" | "ready" | "failed";

export default function RsvpSection(props: RsvpSectionProps) {
  let root!: HTMLDivElement;
  let storage: RsvpStorage | null = null;
  let disposed = false;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  const strings = () => getUiStrings(props.language);
  const configured = (): ConfiguredRsvpSection | null =>
    isConfiguredRsvpSection(props.section) && tallyFormId(props.section.tallyUrl) !== null
      ? props.section
      : null;
  const [mode, setMode] = createSignal<"form" | "submitted">("form");
  const [scriptState, setScriptState] = createSignal<ScriptState>("idle");
  const [names, setNames] = createSignal<string[]>([]);
  const [toast, setToast] = createSignal<string | null>(null);

  const clearToastTimer = (): void => {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  };

  const clearToast = (): void => {
    clearToastTimer();
    setToast(null);
  };

  const showToast = (message: string): void => {
    clearToastTimer();
    setToast(message);
    toastTimer = setTimeout(() => {
      toastTimer = null;
      setToast(null);
    }, 3800);
  };

  const listId = () => `rsvp-${props.section.id}-names`;
  const confirmationMessage = (attendance: TallyAttendance, name: string | null): string => {
    const messages = props.section.messages;
    if (attendance === "declined") {
      if (name === null) {
        return messages?.generic ?? strings().rsvpDeclinedGeneric;
      }
      return formatUiString(messages?.declined ?? strings().rsvpDeclinedNamed, { name });
    }
    if (attendance === "unknown") {
      return messages?.generic ?? strings().rsvpUnknown;
    }
    if (name === null) {
      return messages?.generic ?? strings().rsvpHappyGeneric;
    }
    return formatUiString(messages?.accepted ?? strings().rsvpHappyNamed, { name });
  };

  const loadForm = (): void => {
    if (disposed || mode() !== "form" || !configured()) {
      return;
    }
    if (scriptState() === "ready") {
      queueMicrotask(() => {
        if (!loadTallyEmbeds()) {
          setScriptState("failed");
        }
      });
      return;
    }
    if (scriptState() === "loading") {
      return;
    }

    setScriptState("loading");
    void ensureTallyScript().then((ok) => {
      if (disposed) {
        return;
      }
      if (!ok) {
        setScriptState("failed");
        return;
      }
      setScriptState("ready");
      queueMicrotask(() => {
        if (!loadTallyEmbeds()) {
          setScriptState("failed");
        }
      });
    });
  };

  const observeForm = (): void => {
    if (typeof IntersectionObserver === "undefined") {
      loadForm();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          loadForm();
        }
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(root);
    onCleanup(() => observer.disconnect());
  };

  const handleMessage = (event: MessageEvent): void => {
    if (disposed || mode() !== "form") {
      return;
    }

    const section = configured();
    if (!section) {
      return;
    }
    const formId = tallyFormId(section.tallyUrl);
    if (!formId) {
      return;
    }

    const result = tallyNameFromEvent(event, formId, section.nameFieldId);
    if (!result) {
      return;
    }

    const name = result.kind === "name" ? result.name : null;
    let attendance: TallyAttendance = "accepted";
    if (section.attendance) {
      attendance =
        tallyAttendanceFromEvent(
          event,
          formId,
          section.attendance.fieldId,
          section.attendance.acceptedValues,
          section.attendance.declinedValues,
        ) ?? "unknown";
    }

    if (attendance === "accepted" && name !== null) {
      setNames(appendRsvpName(storage, name));
    }
    setMode("submitted");
    showToast(confirmationMessage(attendance, name));
  };

  const handleAddAnother = (): void => {
    clearToast();
    setMode("form");
    loadForm();
  };

  onMount(() => {
    if (!configured()) {
      return;
    }

    storage = getSessionStorage();
    const stored = readRsvpNames(storage);
    if (stored.length > 0) {
      setNames(stored);
      setMode("submitted");
    }

    window.addEventListener("message", handleMessage);
    if (mode() === "form") {
      observeForm();
    }
  });

  onCleanup(() => {
    disposed = true;
    clearToastTimer();
    window.removeEventListener("message", handleMessage);
  });

  return (
    <div class={styles.rsvp} data-rsvp-slot={props.section.id} ref={root}>
      <Show
        when={configured()}
        fallback={
          <p class={styles.unavailable} role="status">
            {formatUiString(strings().rsvpUnavailable, { language: props.language })}
          </p>
        }
      >
        {(section) => (
          <>
            <Show when={names().length > 0}>
              <div class={styles.confirmation}>
                <div class={styles.listWrapper}>
                  <h3 class={styles.listTitle} id={listId()}>
                    {strings().rsvpListTitle}
                  </h3>
                  <ul class={styles.names} aria-labelledby={listId()}>
                    <For each={names()}>{(name) => <li class={styles.name}>{name}</li>}</For>
                  </ul>
                </div>
              </div>
            </Show>

            <Show when={toast()}>
              {(message) => (
                <div class={styles.toast} role="status" aria-live="polite" data-toast="true">
                  {message()}
                </div>
              )}
            </Show>

            <Show
              when={mode() === "form"}
              fallback={
                <button type="button" class={styles.addButton} onClick={handleAddAnother}>
                  {strings().rsvpAddAnother}
                </button>
              }
            >
              <div class={styles.form}>
                <Show
                  when={scriptState() !== "failed"}
                  fallback={
                    <a
                      class={styles.fallback}
                      href={section().tallyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      referrerpolicy="no-referrer"
                    >
                      {strings().rsvpFallback}
                    </a>
                  }
                >
                  <iframe
                    ref={() => {
                      if (scriptState() === "ready") {
                        queueMicrotask(() => {
                          if (!loadTallyEmbeds()) {
                            setScriptState("failed");
                          }
                        });
                      }
                    }}
                    class={styles.iframe}
                    data-tally-src={section().tallyUrl}
                    loading="lazy"
                    referrerpolicy="no-referrer"
                    title={strings().rsvpFormTitle}
                    width="100%"
                    height="640"
                    frameborder="0"
                  />
                </Show>
              </div>
            </Show>
          </>
        )}
      </Show>
    </div>
  );
}
