// Запустити зі свіжим dev-сервером. OUT визначає каталог для cpu/heap та trace.
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
const out = process.env.OUT ?? "profiles";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
  await page.goto("http://127.0.0.1:5173/?profile");
  await page.click("#load");
  await page.fill("[name=pilot]", "Profile");
  await page.selectOption("[name=room]", "orbit");
  await page.click("[name=join]");
  await page.waitForFunction(() =>
    document.querySelector("#hud").textContent.includes("RTT"),
  );
  const bots = await (
    await page.request.post(
      "http://127.0.0.1:3000/api/rooms/orbit/bots?count=8",
    )
  ).json();
  if (bots.bots !== 8) throw Error("Потрібна свіжа кімната і 8 ботів");
  await page.locator("canvas").focus();
  await page.keyboard.down("Space");
  await page.keyboard.down("w");
  await page.waitForTimeout(3000);
  const c = await page.context().newCDPSession(page);
  await c.send("Profiler.enable");
  await c.send("HeapProfiler.startSampling", {
    samplingInterval: 32768,
    includeObjectsCollectedByMinorGC: true,
    includeObjectsCollectedByMajorGC: true,
  });
  const events = [];
  c.on("Tracing.dataCollected", ({ value }) => events.push(...value));
  await c.send("Tracing.start", {
    categories: "devtools.timeline,v8,blink.user_timing",
    transferMode: "ReportEvents",
  });
  await c.send("Profiler.start");
  const frames = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const frames = [];
        let first;
        let last;
        function sample(t) {
          first ??= t;
          if (last !== undefined) frames.push(t - last);
          last = t;
          if (t - first >= 30000) resolve(frames);
          else requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      }),
  );
  const { profile: cpu } = await c.send("Profiler.stop");
  const done = new Promise((resolve) =>
    c.once("Tracing.tracingComplete", resolve),
  );
  await c.send("Tracing.end");
  await done;
  const { profile: heap } = await c.send("HeapProfiler.stopSampling");
  const stats = await (
    await page.request.get("http://127.0.0.1:3000/api/performance")
  ).json();
  for (const [file, value] of Object.entries({
    "browser.cpuprofile": cpu,
    "heap.json": heap,
    "trace.json": { traceEvents: events },
    "frames.json": frames,
    "stats.json": stats,
  }))
    await writeFile(`${out}/${file}`, JSON.stringify(value));
  console.log(out, frames.length, "кадрів", events.length, "подій");
  await page.waitForTimeout(30000);
} finally {
  await browser.close();
}
