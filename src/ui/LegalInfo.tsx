import { createSignal, createUniqueId, For, onCleanup, onMount, Show } from "solid-js";
import type { SupportedLanguage } from "../content/types";
import styles from "./LegalInfo.module.css";
import { getUiStrings } from "./strings";

type LegalInfoProps = {
  language: SupportedLanguage;
};

export default function LegalInfo(props: LegalInfoProps) {
  const strings = () => getUiStrings(props.language);
  const panelId = createUniqueId();
  const headingId = `${panelId}-title`;

  let root!: HTMLFieldSetElement;
  let trigger!: HTMLButtonElement;
  let pointerDown = false;
  let hovering = false;
  let returnFocusing = false;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;
  const [open, setOpen] = createSignal(false);

  const cancelClose = (): void => {
    if (closeTimer !== null) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  };

  const openPanel = (): void => {
    cancelClose();
    setOpen(true);
  };

  const closePanel = (returnFocus: boolean): void => {
    cancelClose();
    hovering = false;
    setOpen(false);
    if (returnFocus) {
      returnFocusing = true;
      trigger.focus();
      returnFocusing = false;
    }
  };

  const handlePointerDown = (): void => {
    pointerDown = true;
  };

  const handlePointerUp = (): void => {
    pointerDown = false;
  };

  const handlePointerEnter = (event: PointerEvent): void => {
    if (event.pointerType === "touch") {
      return;
    }
    hovering = true;
    openPanel();
  };

  const handlePointerLeave = (event: PointerEvent): void => {
    if (event.pointerType === "touch") {
      return;
    }
    hovering = false;
    if (root.contains(document.activeElement)) {
      return;
    }
    cancelClose();
    closeTimer = setTimeout(() => {
      if (!hovering && !root.contains(document.activeElement)) {
        closePanel(false);
      }
    }, 120);
  };

  const handleClick = (): void => {
    if (open() && hovering) {
      return;
    }
    if (open()) {
      closePanel(true);
      return;
    }
    openPanel();
  };

  const handleFocus = (): void => {
    if (!pointerDown && !returnFocusing) {
      openPanel();
    }
  };

  const handleFocusOut = (event: FocusEvent): void => {
    const next = event.relatedTarget;
    if (next instanceof Node && root.contains(next)) {
      return;
    }
    if (!hovering) {
      closePanel(false);
    }
  };

  const handleDocumentKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && open()) {
      event.stopPropagation();
      closePanel(true);
    }
  };

  const handleOutsidePointerDown = (event: PointerEvent): void => {
    if (!open()) {
      return;
    }
    const target = event.target;
    if (target instanceof Node && root.contains(target)) {
      return;
    }
    closePanel(root.contains(document.activeElement));
  };

  onMount(() => {
    document.addEventListener("pointerdown", handleOutsidePointerDown, true);
    document.addEventListener("keydown", handleDocumentKeyDown);
  });

  onCleanup(() => {
    cancelClose();
    document.removeEventListener("pointerdown", handleOutsidePointerDown, true);
    document.removeEventListener("keydown", handleDocumentKeyDown);
  });

  return (
    <fieldset
      class={styles.legal}
      aria-label={strings().legalTrigger}
      ref={root}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocusOut={handleFocusOut}
    >
      <button
        ref={trigger}
        type="button"
        class={styles.trigger}
        aria-expanded={open()}
        aria-controls={panelId}
        onClick={handleClick}
        onFocus={handleFocus}
      >
        <span class={styles.icon} aria-hidden="true">
          i
        </span>
        {strings().legalTrigger}
      </button>

      <Show when={open()}>
        <div
          class={styles.panel}
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={headingId}
        >
          <div class={styles.header}>
            <h2 class={styles.title} id={headingId}>
              {strings().legalHeading}
            </h2>
            <button
              type="button"
              class={styles.close}
              aria-label={strings().legalClose}
              onClick={() => closePanel(true)}
            >
              ×
            </button>
          </div>
          <ul class={styles.points}>
            <For each={strings().legalPoints}>{(point) => <li>{point}</li>}</For>
          </ul>
        </div>
      </Show>
    </fieldset>
  );
}
