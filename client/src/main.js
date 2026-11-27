import { fetchJson, loadAll, withRetry } from "./assets/loader.js";
import { bindAudio, unlockAudio } from "./audio.js";
import { createInput } from "./input.js";
import { Lobby } from "./lobby/lobby.js";
import { bindLobby } from "./lobby/view.js";
import { enterChat, leaveChat } from "./net/chat.js";
import { networkGame } from "./net/play.js";
import { createRenderer } from "./render/draw.js";
const input = createInput(window);
let draw;
let assets;
let game;
const canvas = document.querySelector("canvas");
const lobby = new Lobby();
const openLobby = bindLobby(lobby);
const loadButton = document.querySelector("#load");
const cancel = document.querySelector("#cancel");
const status = document.querySelector("#status");
const footer = document.querySelector("footer");
let controller;
function progress(done, total, id) {
  const ctx = canvas.getContext("2d");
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
    document.querySelector("#loading").hidden = true;
    openLobby();
  } catch (e) {
    status.textContent = signal.aborted
      ? "Завантаження скасовано"
      : e.name === "TimeoutError"
        ? "Час запиту вичерпано"
        : e.message;
    loadButton.textContent = "Повторити";
    loadButton.disabled = false;
  } finally {
    cancel.hidden = true;
  }
};
cancel.onclick = () => controller.abort();
lobby.addEventListener("join", ({ detail: { room, name } }) => {
  const bus = new EventTarget();
  bindAudio(bus, assets);
  game = networkGame(draw, input, bus);
  const connection = enterChat(room.id, name, game.message);
  document.querySelector("#lobby").hidden = true;
  footer.hidden = false;
  canvas.focus();
  document.querySelector("#session").textContent = `${name} · ${room.name}`;
  game.start(connection);
});
document.querySelector("#leave").onclick = () => {
  leaveChat();
  game.stop();
  footer.hidden = true;
  for (const id of ["score", "session", "hud"])
    document.getElementById(id).textContent = "";
  openLobby();
};
window.addEventListener("pagehide", () => {
  leaveChat();
  controller?.abort();
  lobby.close();
  game?.stop();
});
