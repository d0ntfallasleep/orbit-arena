import { summarize } from "./replay-summary.ts";
self.onmessage = (e: MessageEvent<ArrayBuffer>) => {
  try {
    self.postMessage(summarize(e.data));
  } catch {
    self.postMessage({ error: "Некоректний NDJSON" });
  }
};
