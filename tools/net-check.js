import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { hash } from "@orbit/shared/fixture.ts";
import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: [
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
});
try {
  const url = process.env.GAME_URL ?? "http://127.0.0.1:5173";
  const pages = await Promise.all(
    [1, 2].map(() =>
      browser.newPage({ viewport: { width: 680, height: 645 } }),
    ),
  );
  const errors = [];
  let firstX;
  let remoteMoved = false;
  let remoteShot = false;
  pages[1].on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string") return;
      const m = JSON.parse(payload);
      if (m.type !== "snapshot") return;
      const other = m.entities.find(
        (e) => e.kind === "ship" && e.slot && e.slot !== m.me,
      );
      if (other) {
        firstX ??= other.x;
        if (Math.abs(other.x - firstX) > 8) remoteMoved = true;
        if (
          m.entities.some((e) => e.kind === "bullet" && e.slot === other.slot)
        )
          remoteShot = true;
      }
    }),
  );

  for (const [i, p] of pages.entries()) {
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(url + (i ? "/?codec=json" : "/"));
    await p.click("#load");
    await p.fill("[name=pilot]", i ? "Max" : "Kolya");
    if (!i) {
      await p.fill("[name=newRoom]", "Мережева арена");
      await p.click("[name=create]");
    }
    await p.locator("[name=room]").selectOption({ label: "Мережева арена" });
    await p.click("[name=join]");
    await p.waitForFunction(() =>
      document.querySelector("#hud").textContent.includes("RTT"),
    );
    for (const [name, value] of [
      ["lag", "100"],
      ["jitter", "30"],
      ["drop", "2"],
    ])
      await p.fill(`[name=${name}]`, value);
    await p.locator("canvas").focus();
  }
  const p = pages[0];
  const actual = await p.evaluate(async () => {
    const { hash } = await import("/src/net/check-hash.ts");
    return hash();
  });
  assert.equal(actual, hash());
  console.log("Node/Chromium", actual);
  await pages[0].uncheck("[name=predict]");
  await pages[0].locator("canvas").focus();
  await pages[0].keyboard.down("w");
  await pages[0].waitForTimeout(1400);
  console.log("без prediction", await p.locator("#hud").innerText());
  await pages[0].check("[name=predict]");
  await Promise.all(
    pages.map(async (page) => {
      await page.locator("canvas").focus();
      await page.keyboard.down("w");
      await page.keyboard.down("Space");
    }),
  );
  const dir = process.env.CAPTURE;
  if (dir) await mkdir(dir, { recursive: true });
  const start = Date.now();
  const frames = dir ? 100 : 10;
  for (let i = 0; i < frames; i++) {
    if (i % 16 === 0)
      await Promise.all(pages.map((p, j) => p.keyboard.down(j ? "a" : "d")));
    if (i % 16 === 7)
      await Promise.all(pages.map((p, j) => p.keyboard.up(j ? "a" : "d")));
    if (dir)
      await Promise.all(
        pages.map((p, j) =>
          p.screenshot({
            path: `${dir}/${j}-${String(i).padStart(3, "0")}.png`,
          }),
        ),
      );
    await new Promise((r) =>
      setTimeout(r, Math.max(0, start + 200 * (i + 1) - Date.now())),
    );
  }
  console.log("prediction", await p.locator("#hud").innerText());
  assert.deepEqual(errors, []);
  assert.ok(
    remoteMoved && remoteShot,
    "другий браузер отримав рух і кулю першого",
  );
} finally {
  await browser.close();
}
