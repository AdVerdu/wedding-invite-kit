import { createEffect, For, onCleanup, onMount, Show } from "solid-js";
import type { Content, SupportedLanguage } from "../content/types";
import { scrollProgressFrom } from "../scene/scroll";
import Countdown from "./Countdown";
import { formatEventDate } from "./formatDate";
import styles from "./Invitation.module.css";
import InvitationSection from "./InvitationSection";
import LegalInfo from "./LegalInfo";

type InvitationProps = {
  content: Content;
  language: SupportedLanguage;
  label: string;
  scrollTracking?: boolean;
  onScrollProgress?: (progress: number) => void;
};

export default function Invitation(props: InvitationProps) {
  let invitation!: HTMLElement;

  const names = () => props.content.couple.names.join(" & ");
  const date = () => formatEventDate(props.content.event.date, props.language);

  onMount(() => {
    invitation.focus({ preventScroll: true });
  });

  createEffect(() => {
    if (!props.scrollTracking) {
      props.onScrollProgress?.(0);
      return;
    }

    const element = invitation;
    if (!element) {
      return;
    }

    const update = () => {
      props.onScrollProgress?.(
        scrollProgressFrom(element.scrollTop, element.scrollHeight, element.clientHeight),
      );
    };

    element.addEventListener("scroll", update, { passive: true });
    update();
    onCleanup(() => element.removeEventListener("scroll", update));
  });

  return (
    <main ref={invitation} class={styles.invitation} tabIndex={-1} aria-label={props.label}>
      <section class={styles.hero} aria-labelledby="invitation-title">
        <p class={styles.kicker}>{props.label}</p>
        <h1 class={styles.names} id="invitation-title">
          {names()}
        </h1>
        <p class={styles.date}>
          <time dateTime={props.content.event.date}>{date()}</time>
        </p>
        <Show when={props.content.event.countdown}>
          {(countdown) => <Countdown date={props.content.event.date} content={countdown()} />}
        </Show>
      </section>
      <div
        class={styles.sections}
        data-section-numbers={props.content.sectionNumbers === true ? "true" : "false"}
      >
        <For each={props.content.sections}>
          {(section) => <InvitationSection section={section} language={props.language} />}
        </For>
      </div>
      <footer class={styles.footer}>
        <LegalInfo language={props.language} />
      </footer>
    </main>
  );
}
