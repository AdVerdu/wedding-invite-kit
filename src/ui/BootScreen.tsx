import styles from "./BootScreen.module.css";

type BootScreenProps = {
  message: string;
};

export default function BootScreen(props: BootScreenProps) {
  return (
    <main class={styles.screen} aria-busy="true">
      <div class={styles.mark} aria-hidden="true">
        <span class={styles.dot} />
        <span class={styles.dot} />
        <span class={styles.dot} />
      </div>
      <p class={styles.message} role="status">
        {props.message}
      </p>
    </main>
  );
}
