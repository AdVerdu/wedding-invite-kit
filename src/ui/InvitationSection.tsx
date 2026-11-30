import { For, Show } from "solid-js";
import { isRsvpSection } from "../content/sections";
import type { Section, SupportedLanguage } from "../content/types";
import ContentBlock from "./ContentBlock";
import styles from "./Invitation.module.css";
import RsvpSection from "./RsvpSection";

type InvitationSectionProps = {
  section: Section;
  language: SupportedLanguage;
};

export default function InvitationSection(props: InvitationSectionProps) {
  const titleId = () => `${props.section.id}-title`;
  const rsvp = () => (isRsvpSection(props.section) ? props.section : undefined);
  const blocks = () => (isRsvpSection(props.section) ? [] : props.section.blocks);

  return (
    <section
      class={styles.section}
      id={props.section.id}
      aria-labelledby={props.section.title ? titleId() : undefined}
    >
      <Show when={props.section.title}>
        {(title) => (
          <h2 class={styles.sectionTitle} id={titleId()}>
            {title()}
          </h2>
        )}
      </Show>
      <Show
        when={rsvp()}
        fallback={
          <div class={styles.blocks}>
            <For each={blocks()}>{(block) => <ContentBlock block={block} />}</For>
          </div>
        }
      >
        {(section) => <RsvpSection section={section()} language={props.language} />}
      </Show>
    </section>
  );
}
