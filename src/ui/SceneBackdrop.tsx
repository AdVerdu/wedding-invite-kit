import { createSignal, Show } from "solid-js";
import { averageColor } from "./averageColor";
import styles from "./SceneBackdrop.module.css";

type SceneBackdropProps = {
  image?: string;
  faded?: boolean;
  unloaded?: boolean;
};

export default function SceneBackdrop(props: SceneBackdropProps) {
  const [background, setBackground] = createSignal<string | undefined>();
  const fadedClass = styles.imageFaded ?? "";

  const handleLoad = (event: Event) => {
    setBackground(averageColor(event.currentTarget as HTMLImageElement));
  };

  return (
    <div class={styles.backdrop} aria-hidden="true">
      <div class={styles.fallback} style={{ "background-color": background() }} />
      <Show when={props.unloaded === true ? undefined : props.image}>
        {(image) => (
          <img
            class={styles.image}
            classList={fadedClass ? { [fadedClass]: props.faded === true } : {}}
            src={image()}
            alt=""
            onLoad={handleLoad}
          />
        )}
      </Show>
    </div>
  );
}
