import { fetchJson, loadAll, withRetry } from "./assets/loader.js";
import { bindAudio, unlockAudio } from "./audio.js";
import { bindHud } from "./hud.js";
import { createInput } from "./input.js";
import { Lobby } from "./lobby/lobby.js";
import { bindLobby } from "./lobby/view.js";
import { createLoop } from "./loop.js";
import { enterChat, leaveChat } from "./net/chat.js";
import { createRenderer } from "./render/draw.js";
import { homing } from "./sim/behaviors.js";
import { Asteroid, Pickup } from "./sim/objects.js";
import { Ship } from "./sim/ship.js";
import { Vector2 } from "./sim/vector.js";
import { World } from "./sim/world.js";
const input = createInput(window);
let draw;
let assets;
let arena;
let updateHud;
const canvas = document.querySelector("canvas");
const mode = document.querySelector("#mode");

let world;
let loop;
function reset() {
  world = new World();
  bindAudio(world, assets);
  updateHud = bindHud(world);
  world.spawn(new Ship(new Vector2(480, 270)));
  world.spawn(new Ship(new Vector2(...arena.enemy), false));
  world.spawn(new Asteroid(new Vector2(...arena.rock), new Vector2(-8, 0)));
  world.spawn(
    new Asteroid(
      new Vector2(180, 390),
      new Vector2(35, 15),
      homing((e) => e.kind === "ship" && e.player, 0.9),
    ),
  );
  world.spawn(new Pickup(new Vector2(555, 270)));
}
function start() {
  loop?.stop();
  reset();
  loop = createLoop({
    mode: mode.value,
    simulate(dt) {
      if (input.justPressed("KeyR")) reset();
      const left = input.isDown("ArrowLeft") || input.isDown("KeyA");
      const right = input.isDown("ArrowRight") || input.isDown("KeyD");
      const tap = input.justPressed("Space");
      world.step(dt, {
        turn: Number(right) - Number(left),
        thrust: input.isDown("KeyW") || input.isDown("ArrowUp"),
        fire: tap || input.isDown("Space"),
      });
    },
    render(alpha, stats) {
      draw(world, alpha);
      updateHud(world, stats);
    },
  });
  loop.start();
}
mode.addEventListener("change", () => {
  mode.blur();
  start();
});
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
  enterChat(room.id, name);
  arena = assets.arenas[room.arena];
  document.querySelector("#lobby").hidden = true;
  footer.hidden = false;
  canvas.focus();
  document.querySelector("#session").textContent = `${name} · ${room.name}`;
  start();
});
document.querySelector("#leave").onclick = () => {
  leaveChat();
  loop.stop();
  footer.hidden = true;
  for (const id of ["score", "session", "hud"])
    document.getElementById(id).textContent = "";
  openLobby();
};
window.addEventListener("pagehide", () => {
  leaveChat();
  controller?.abort();
  lobby.close();
  loop?.stop();
});
