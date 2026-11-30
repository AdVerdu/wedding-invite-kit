export const TALLY_SCRIPT_URL = "https://tally.so/widgets/embed.js";

type TallyGlobal = {
  loadEmbeds?: () => void;
};

declare global {
  interface Window {
    Tally?: TallyGlobal;
  }
}

export type TallyScriptOptions = {
  document?: Document;
  window?: Window;
  timeoutMs?: number;
};

const pendingByDocument = new WeakMap<Document, Promise<boolean>>();

export function ensureTallyScript(options: TallyScriptOptions = {}): Promise<boolean> {
  const doc = options.document ?? document;
  const win = options.window ?? window;
  const existing = pendingByDocument.get(doc);
  if (existing) {
    return existing;
  }

  const promise = new Promise<boolean>((resolve) => {
    if (typeof win.Tally?.loadEmbeds === "function") {
      resolve(true);
      return;
    }

    let done = false;
    const finish = (value: boolean): void => {
      if (done) {
        return;
      }
      done = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(false), options.timeoutMs ?? 10000);
    const onLoad = (): void => finish(typeof win.Tally?.loadEmbeds === "function");
    const onError = (): void => finish(false);

    const script = doc.querySelector<HTMLScriptElement>(`script[src="${TALLY_SCRIPT_URL}"]`);
    if (script) {
      script.addEventListener("load", onLoad, { once: true });
      script.addEventListener("error", onError, { once: true });
      return;
    }

    const element = doc.createElement("script");
    element.src = TALLY_SCRIPT_URL;
    element.async = true;
    element.dataset.tallyScript = "true";
    element.addEventListener("load", onLoad, { once: true });
    element.addEventListener("error", onError, { once: true });
    (doc.head ?? doc.body)?.appendChild(element);
  });

  pendingByDocument.set(doc, promise);
  return promise;
}

export function loadTallyEmbeds(win: Window = window): boolean {
  try {
    const tally = win.Tally;
    if (typeof tally?.loadEmbeds !== "function") {
      return false;
    }
    tally.loadEmbeds();
    return true;
  } catch {
    return false;
  }
}
