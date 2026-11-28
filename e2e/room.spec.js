import { expect, test } from "playwright/test";
import { hash } from "../shared/fixture.ts";
test("два пілоти бачать склад кімнати, рух і чат", async ({
  browser,
  baseURL,
}) => {
  const a = await browser.newContext();
  const b = await browser.newContext();
  try {
    const one = await a.newPage();
    const two = await b.newPage();
    let startX;
    let latestX;
    two.on("websocket", (s) =>
      s.on("framereceived", ({ payload }) => {
        if (typeof payload !== "string") return;
        const m = JSON.parse(payload);
        const other = m.entities?.find(
          (e) => e.kind === "ship" && e.slot === 1,
        );
        if (other) {
          startX ??= other.x;
          latestX = other.x;
        }
      }),
    );
    for (const [i, p] of [one, two].entries()) {
      await p.goto(baseURL + (i ? "/?codec=json" : "/"));
      await p.click("#load");
      await p.fill("[name=pilot]", i ? "Max" : "Kolya");
      await p.selectOption("[name=room]", "orbit");
      await p.click("[name=join]");
      await expect(p.locator("#hud")).toContainText("RTT");
    }
    for (const p of [one, two])
      await expect(p.locator("#roster")).toHaveText("Kolya, Max");
    await expect.poll(() => startX).toBeDefined();
    await one.locator("canvas").focus();
    await one.keyboard.down("w");
    await expect
      .poll(() => Math.abs(latestX - startX), { timeout: 500, intervals: [10] })
      .toBeGreaterThan(1);
    await one.keyboard.up("w");
    await one.fill("[name=message]", "Бачу рух");
    await one.press("[name=message]", "Enter");
    await expect(
      two.getByText("Kolya · Бачу рух", { exact: true }),
    ).toBeVisible();
    await two.click("[name=summary]");
    await expect(two.locator("#summary")).toContainText("Повідомлення: 1");
    await two.click("[name=bots]");
    await expect(two.locator("[name=bots]")).toHaveText("Ботів додано");
  } finally {
    await a.close();
    await b.close();
  }
});

test("300 кроків дають однаковий хеш у Node та Chromium", async ({ page }) => {
  await page.goto("http://127.0.0.1:5183");
  const client = await page.evaluate(async () =>
    (await import("/src/net/check-hash.ts")).hash(),
  );
  expect(hash()).toBe("12ede802");
  expect(client).toBe(hash());
});
