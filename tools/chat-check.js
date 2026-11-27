import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const url = process.env.GAME_URL ?? "http://127.0.0.1:5173";
  const a = await browser.newPage();
  const b = await browser.newPage();
  async function lobby(p, name) {
    await p.goto(url);
    await p.click("#load");
    await p.locator("[name=pilot]").fill(name);
  }
  await Promise.all([lobby(a, "Kolya"), lobby(b, "Nova")]);
  await a.locator("[name=newRoom]").fill("Тест чату");
  await a.click("[name=create]");
  await a.waitForFunction(
    () =>
      document.querySelector("[name=room]").selectedOptions[0]?.textContent ===
      "Тест чату",
  );
  const id = await a.locator("[name=room]").inputValue();
  await b.click("[name=refresh]");
  await b.selectOption("[name=room]", id);
  await a.click("[name=join]");
  await b.click("[name=join]");
  await a.waitForFunction(() =>
    document.querySelector("#roster").textContent.includes("Nova"),
  );
  await a.fill("[name=message]", "Перевірка");
  await a.press("[name=message]", "Enter");
  await b.getByText("Kolya · Перевірка", { exact: true }).waitFor();
  const href = await b.locator("#chat a").getAttribute("href");
  await a.click("#leave");
  await b.waitForFunction(
    () => document.querySelector("#roster").textContent === "Nova",
  );
  await b.click("#leave");
  await b.waitForFunction(
    async (room) =>
      !(await (await fetch("/api/rooms")).json()).some((r) => r.id === room),
    id,
  );
  const log = await (await b.request.get(url + href)).text();
  assert.deepEqual(
    log
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).type),
    ["join", "join", "chat", "leave", "leave"],
  );
  console.log(
    "PASS: дві вкладки, створення кімнати, roster, чат, вихід, очищення, NDJSON.",
  );
} finally {
  await browser.close();
}
