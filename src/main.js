import { createInput } from "./input.js";
import { createLoop } from "./loop.js";
import { createRenderer } from "./render/draw.js";
import { integrate, newShip } from "./sim/ship.js";
const input = createInput(window);
const draw = createRenderer(document.querySelector("canvas"));
const hud = document.querySelector("#hud");
const mode = document.querySelector("#mode");
let ship;
let previous;
let loop;
function start() {
  loop?.stop();
  ship = newShip();
  previous = ship;
  loop = createLoop({
    mode: mode.value,
    simulate(dt) {
      if (input.justPressed("KeyR")) ship = newShip();
      previous = ship;
      const left = input.isDown("KeyA") || input.isDown("ArrowLeft");
      const right = input.isDown("KeyD") || input.isDown("ArrowRight");
      ship = integrate(
        ship,
        {
          turn: Number(right) - Number(left),
          thrust: input.isDown("KeyW") || input.isDown("ArrowUp"),
        },
        dt,
      );
    },
    render(alpha, stats) {
      draw(previous, ship, alpha);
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
