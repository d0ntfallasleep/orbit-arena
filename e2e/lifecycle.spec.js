import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { expect, test } from "playwright/test";
test("раптове завершення сервера повертає обох пілотів у лобі", async ({
  browser,
}) => {
  const dir = await mkdtemp(`${tmpdir()}/arena-kill-`);
  const url = "http://127.0.0.1:3989";
  const server = fork("server/main.ts", [], {
    silent: true,
    env: { ...process.env, PORT: "3989", LOG_DIR: dir, ALLOWED_ORIGINS: url },
  });
  server.stdout.resume();
  server.stderr.resume();
  const done = once(server, "exit");
  const pages = [];
  try {
    await expect
      .poll(() =>
        fetch(`${url}/ready`).then(
          (r) => r.ok,
          () => false,
        ),
      )
      .toBe(true);
    for (const name of ["Kolya", "Max"]) {
      const p = await browser.newPage();
      pages.push(p);
      await p.goto(url);
      await p.click("#load");
      await p.fill("[name=pilot]", name);
      await p.selectOption("[name=room]", "orbit");
      await p.click("[name=join]");
      await expect(p.locator("#hud")).toContainText("RTT");
    }
    server.kill("SIGKILL");
    await done;
    for (const p of pages) await expect(p.locator("#lobby")).toBeVisible();
  } finally {
    if (server.exitCode === null && !server.signalCode) server.kill();
    await done;
    for (const p of pages) await p.close();
    await rm(dir, { recursive: true, force: true });
  }
});
test("мобільний клієнт має маніфест, service worker та кнопки керування", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    const p = await context.newPage();
    await p.goto(baseURL);
    const manifest = await (
      await p.request.get(`${baseURL}/app.webmanifest`)
    ).json();
    expect(manifest.display).toBe("standalone");
    for (const icon of manifest.icons)
      expect((await p.request.get(baseURL + icon.src)).ok()).toBeTruthy();
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await p.click("#load");
    await p.fill("[name=newRoom]", "Mobile");
    await p.click("[name=create]");
    await p.click("[name=join]");
    await expect(p.locator("#touch-controls button").first()).toBeVisible();
  } finally {
    await context.close();
  }
});
