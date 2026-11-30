import { For, type JSX, Show } from "solid-js";
import type { ContentBlock as ContentBlockType } from "../content/types";
import styles from "./Invitation.module.css";

type SafeLinkProps = {
  href: string;
  class?: string;
  children: JSX.Element;
};

function SafeLink(props: SafeLinkProps) {
  const external = () => /^https?:/i.test(props.href);

  return (
    <a
      class={props.class}
      href={props.href}
      target={external() ? "_blank" : undefined}
      rel={external() ? "noopener noreferrer" : undefined}
    >
      {props.children}
    </a>
  );
}

type ContentBlockProps = {
  block: ContentBlockType;
};

export default function ContentBlock(props: ContentBlockProps) {
  switch (props.block.type) {
    case "text":
      return <p class={styles.text}>{props.block.text}</p>;

    case "paragraphs":
      return (
        <For each={props.block.paragraphs}>
          {(paragraph) => <p class={styles.paragraph}>{paragraph}</p>}
        </For>
      );

    case "list":
      return (
        <ul class={styles.list}>
          <For each={props.block.items}>
            {(item) => (
              <li class={styles.listItem}>
                <Show
                  when={item.href}
                  fallback={<span class={styles.listLabel}>{item.label}</span>}
                >
                  {(href) => (
                    <SafeLink class={styles.link} href={href()}>
                      {item.label}
                    </SafeLink>
                  )}
                </Show>
                <Show when={item.value}>
                  <span class={styles.listValue}>{item.value}</span>
                </Show>
              </li>
            )}
          </For>
        </ul>
      );

    case "links":
      return (
        <ul class={styles.list}>
          <For each={props.block.items}>
            {(item) => (
              <li class={styles.listItem}>
                <SafeLink class={styles.link} href={item.href}>
                  {item.label}
                </SafeLink>
              </li>
            )}
          </For>
        </ul>
      );

    case "faq":
      return (
        <dl class={styles.faq}>
          <For each={props.block.items}>
            {(item) => (
              <div class={styles.faqItem}>
                <dt class={styles.faqQuestion}>{item.question}</dt>
                <dd class={styles.faqAnswer}>{item.answer}</dd>
              </div>
            )}
          </For>
        </dl>
      );

    default:
      return null;
  }
}
