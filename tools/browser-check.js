// Перед запуском відкрий Vite: npm run dev.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const url = process.env.GAME_URL || "http://127.0.0.1:5173";
try {
  const page = await browser.newPage();
  const testRooms = {};
  for (const [arena, name] of [
    ["orbit", "Низька орбіта"],
    ["belt", "Пояс астероїдів"],
  ]) {
    const response = await page.request.post(`${url}/api/rooms`, {
      data: { arena, name },
    });
    assert.equal(response.status(), 201);
    testRooms[arena] = (await response.json()).id;
  }
  const orbitOption = `[name=room] option[value="${testRooms.orbit}"]`;
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const fault of ["404", "timeout", "abort", "json"]) {
    const path = fault === "json" ? "**/arenas.json" : "**/orbit.png";
    let calls = 0;
    await page.route(path, async (route) => {
      calls++;
      if (fault === "404")
        return route.fulfill({ status: 404, body: "missing" });
      if (fault === "json")
        return route.fulfill({ contentType: "application/json", body: "{bad" });
      // Залишаємо запит без відповіді до скасування клієнтом.
    });
    await page.goto(url);
    await page.locator("#load").click();
    if (fault === "abort") {
      await page
        .waitForRequest("**/orbit.png", { timeout: 1000 })
        .catch(() => {});
      await page.locator("#cancel").click();
    }
    await page
      .getByRole("button", { name: "Повторити" })
      .waitFor({ timeout: 18000 });
    const message = await page.locator("#status").innerText();
    console.log(fault, calls, message);
    assert.equal(calls, fault === "timeout" ? 3 : 1);
    await page.unroute(path);
    await page.locator("#load").click();
    await page.locator(orbitOption).waitFor({ state: "attached" });
    console.log("Retry → лобі");
  }
  await page.locator("[name=pilot]").fill("Тест");
  await page.locator("[name=room]").selectOption(testRooms.belt);
  await page.locator("[name=join]").click();
  assert.equal(
    await page.locator("#session").innerText(),
    "Тест · Пояс астероїдів",
  );
  await page.locator("#leave").click();
  await page.locator(orbitOption).waitFor({ state: "attached" });
  await page.locator("[name=room]").selectOption(testRooms.orbit);
  await page.locator("[name=join]").click();
  await page.keyboard.down("Space");
  await page.waitForFunction(() =>
    /Очки: [1-9]/.test(document.querySelector("#score").textContent),
  );
  await page.keyboard.up("Space");
  await page.locator("#leave").click();
  await page.route("**/assets/*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 120));
    await route.continue();
  });
  const measurements = await page.evaluate(async () => {
    const { loadAll, fetchJson } = await import("/src/assets/loader.ts");
    const manifest = await fetchJson("/assets/manifest.json");
    const ctx = new AudioContext();
    const results = [];
    for (let i = 0; i < 6; i++) {
      const sequential = i % 2 === 0;
      const t = performance.now();
      const assets = await loadAll(manifest, {
        ctx,
        signal: new AbortController().signal,
        sequential,
      });
      results.push([
        sequential ? "seq" : "all",
        Math.round(performance.now() - t),
      ]);
      assets.sheet.close();
    }
    await ctx.close();
    return results;
  });
  console.log("Час, мс", JSON.stringify(measurements));
  assert.deepEqual(errors, []);
  console.log("Гру, обидві кімнати та відновлення перевірено.");
} finally {
  await browser.close();
}
