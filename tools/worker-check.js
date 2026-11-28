import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage();
  await page.goto(process.env.GAME_URL ?? "http://127.0.0.1:5173");
  console.log(
    await page.evaluate(async () => {
      const { summarize } = await import("/src/net/replay-summary.ts");
      const worker = new Worker("/src/net/replay.worker.ts", {
        type: "module",
      });
      const data = new TextEncoder().encode(
        '{"type":"chat","text":"arena"}\n'.repeat(100000),
      );
      const rows = [];
      try {
        for (let i = 0; i < 9; i++) {
          const buf = data.slice().buffer;
          const t = performance.now();
          const direct = summarize(buf);
          const directMs = performance.now() - t;
          const result = new Promise((ok, bad) => {
            worker.onmessage = (e) => ok(e.data);
            worker.onerror = bad;
          });
          const start = performance.now();
          worker.postMessage(buf, [buf]);
          const mainMs = performance.now() - start;
          const copy = await result;
          if (copy.chat !== direct.chat || buf.byteLength !== 0)
            throw Error("worker");
          if (i)
            rows.push({ directMs, mainMs, totalMs: performance.now() - start });
        }
      } finally {
        worker.terminate();
      }
      return Object.fromEntries(
        Object.keys(rows[0]).map((k) => [
          k,
          rows.map((r) => r[k]).sort((a, b) => a - b)[4],
        ]),
      );
    }),
  );
} finally {
  await browser.close();
}
