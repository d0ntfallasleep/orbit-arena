import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  for (const broken of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: 900, height: 660 },
    });
    let injected = false;
    if (broken)
      await page.route("**/sim/ship.ts*", async (route) => {
        const r = await route.fetch();
        const code = await r.text();
        const marker = "Math.fround(wrap(ship.x + vx * dt, width))";
        assert.ok(code.includes(marker));
        injected = true;
        await route.fulfill({
          response: r,
          body: code.replace(marker, `(${marker} + 8 * (Math.random() - 0.5))`),
        });
      });
    await page.goto(process.env.GAME_URL ?? "http://127.0.0.1:5173");
    await page.click("#load");
    await page.fill("[name=newRoom]", broken ? "Дослід Б" : "Дослід А");
    await page.click("[name=create]");
    await page.selectOption("[name=room]", {
      label: broken ? "Дослід Б" : "Дослід А",
    });
    await page.click("[name=join]");
    await page.fill("[name=lag]", "100");
    await page.locator("canvas").focus();
    await page.waitForTimeout(1200);
    await page.keyboard.down("w");
    const sample = [];
    for (let i = 0; i < 35; i++) {
      await page.waitForTimeout(55);
      const hud = await page.locator("#hud").innerText();
      sample.push(Number(hud.match(/поправка ([\d.]+)/)[1]));
    }
    assert.equal(injected, broken);
    console.log(
      broken ? "Math.random" : "чистий integrate",
      sample.sort((a, b) => a - b)[17],
      Math.max(...sample),
    );
    if (broken) await page.screenshot({ path: "docs/drift.png" });
    await page.close();
  }
} finally {
  await browser.close();
}
