import { createInput } from "./input.js";
import { createLoop } from "./loop.js";
import { createRenderer } from "./render/draw.js";
import { homing } from "./sim/behaviors.js";
import { Asteroid, Pickup } from "./sim/objects.js";
import { Ship } from "./sim/ship.js";
import { Vector2 } from "./sim/vector.js";
import { World } from "./sim/world.js";
const input = createInput(window);
const draw = createRenderer(document.querySelector("canvas"));
const mode = document.querySelector("#mode");
const hud = document.querySelector("#hud");
const score = document.querySelector("#score");
let world;
let loop;
function reset() {
  world = new World();
  world.spawn(new Ship(new Vector2(480, 270)));
  world.spawn(new Ship(new Vector2(840, 110), false));
  world.spawn(new Asteroid(new Vector2(660, 270), new Vector2(-8, 0)));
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
      const player = [...world.ofKind("ship")].find((s) => s.player);
      score.textContent = player
        ? `Очки: ${world.score} · HP: ${player.hp}/3 · Щит: ${player.shield.toFixed(1)} с`
        : `Очки: ${world.score} · Відродження…`;
      hud.textContent = `${stats.sps.toFixed(0)} steps/s · ${stats.fps.toFixed(0)} frames/s · ${stats.ms.toFixed(1)} ms`;
    },
  });
  loop.start();
}
mode.addEventListener("change", () => {
  mode.blur();
  start();
});
start();
