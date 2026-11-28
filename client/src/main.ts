import type { Assets } from "./assets/loader.ts";
import { fetchJson, loadAll, withRetry } from "./assets/loader.ts";
import { bindAudio, unlockAudio } from "./audio.ts";
import { Bus, type GameEvents } from "./bus.ts";
import { context2d, element, errorText } from "./dom.ts";
import { mobileControls } from "./input.ts";
import { createInput } from "./input.ts";
import { Lobby } from "./lobby/lobby.ts";
import { bindLobby } from "./lobby/view.ts";
import { enterChat, leaveChat } from "./net/chat.ts";
import { networkGame } from "./net/play.ts";
import { createRenderer } from "./render/draw.ts";
const input = createInput(window);
let draw: ReturnType<typeof createRenderer>;
let assets: Assets;
let game: ReturnType<typeof networkGame>;
const canvas = element("canvas", HTMLCanvasElement);
const lobby = new Lobby();
const openLobby = bindLobby(lobby);
const loadButton = element("#load", HTMLButtonElement);
const cancel = element("#cancel", HTMLButtonElement);
const status = element("#status", HTMLElement);
const footer = element("footer", HTMLElement);
let controller: AbortController;
function progress(done: number, total: number, id: string) {
  const ctx = context2d(canvas);
  canvas.width = 960;
  canvas.height = 540;
  ctx.fillStyle = "#101b29";
  ctx.fillRect(0, 0, 960, 540);
  ctx.fillStyle = "#364d60";
  ctx.fillRect(240, 260, 480, 14);
  ctx.fillStyle = "#80e5c6";
  ctx.fillRect(240, 260, total ? (480 * done) / total : 0, 14);
  ctx.font = "20px system-ui";
  ctx.fillText(
    total ? `${done} / ${total} · ${id}` : "Завантаження ресурсів",
    240,
    242,
  );
}
loadButton.onclick = async () => {
  controller = new AbortController();
  const { signal } = controller;
  loadButton.disabled = true;
  cancel.hidden = false;
  status.textContent = "";
  progress(0, 0, "");
  try {
    const ctx = await unlockAudio();
    const manifest = await withRetry(
      () =>
        fetchJson(
          "/assets/manifest.json",
          AbortSignal.any([signal, AbortSignal.timeout(3000)]),
        ),
      { signal },
    );
    assets = await loadAll(manifest, { ctx, signal, onProgress: progress });
    draw = createRenderer(canvas, assets.sheet);
    element("#loading", HTMLElement).hidden = true;
    openLobby();
  } catch (e) {
    status.textContent = signal.aborted
      ? "Завантаження скасовано"
      : e instanceof Error && e.name === "TimeoutError"
        ? "Час запиту вичерпано"
        : errorText(e);
    loadButton.textContent = "Повторити";
    loadButton.disabled = false;
  } finally {
    cancel.hidden = true;
  }
};
cancel.onclick = () => controller.abort();
lobby.on("join", ({ room, name }) => {
  const bus = new Bus<GameEvents>();
  bindAudio(bus, assets);
  game = networkGame(draw, input, bus);
  const connection = enterChat(room.id, name, game.message);
  element("#lobby", HTMLElement).hidden = true;
  footer.hidden = false;
  canvas.focus();
  element("#session", HTMLElement).textContent = `${name} · ${room.name}`;
  game.start(connection);
});
element("#leave", HTMLButtonElement).onclick = () => {
  leaveChat();
  game.stop();
  footer.hidden = true;
  for (const id of ["score", "session", "hud"])
    element(`#${id}`, HTMLElement).textContent = "";
  openLobby();
};
window.addEventListener("pagehide", () => {
  leaveChat();
  controller?.abort();
  lobby.close();
  game?.stop();
});
if ("serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js").catch(console.warn);
mobileControls();
