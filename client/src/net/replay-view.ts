import { element } from "../dom.ts";
export function replayView(panel: HTMLElement) {
  const button = element("[name=summary]", HTMLButtonElement, panel);
  const result = element("#summary", HTMLOutputElement, panel);
  const link = element("a", HTMLAnchorElement, panel);
  let worker: Worker | undefined;
  const controller = new AbortController();
  button.onclick = async () => {
    if (link.hidden) return;
    button.disabled = true;
    try {
      const response = await fetch(link.href, { signal: controller.signal });
      if (!response.ok) throw Error("Повтор недоступний");
      const bytes = await response.arrayBuffer();
      controller.signal.throwIfAborted();
      worker = new Worker(new URL("./replay.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = ({ data }) => {
        result.textContent =
          data.error ??
          `Входи: ${data.join} · Виходи: ${data.leave} · Повідомлення: ${data.chat}`;
        worker?.terminate();
        button.disabled = false;
      };
      worker.onerror = () => {
        result.textContent = "Помилка читання";
        worker?.terminate();
        button.disabled = false;
      };
      worker.postMessage(bytes, [bytes]);
    } catch {
      if (!controller.signal.aborted) {
        result.textContent = "Повтор недоступний";
        button.disabled = false;
      }
    }
  };
  return () => {
    controller.abort();
    worker?.terminate();
    button.onclick = null;
    button.disabled = false;
    result.textContent = "";
  };
}
