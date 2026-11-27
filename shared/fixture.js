import { dt, stateOf } from "./protocol.js";
import { Asteroid } from "./sim/objects.js";
import { Ship } from "./sim/ship.js";
import { Vector2 } from "./sim/vector.js";
import { World } from "./sim/world.js";
// Однаковий сценарій для Node, браузера і порівняння кодеків.
export function fixture(seed = 123) {
  const world = new World(seed);
  for (let i = 0; i < 4; i++)
    world.spawn(new Ship(new Vector2(110 + 160 * i, 150 + 40 * i))).slot =
      i + 1;
  world.spawn(new Asteroid(new Vector2(300, 400), new Vector2(17, 12)));
  const frames = [];
  for (let tick = 1; tick <= 300; tick++) {
    const inputs = new Map();
    for (let slot = 1; slot <= 4; slot++)
      inputs.set(slot, {
        seq: tick,
        turn: tick % 60 < 20 ? 1 : 0,
        thrust: tick % 80 < 65,
        fire: tick % 12 === 0,
      });
    world.step(dt, inputs);
    frames.push({
      v: 1,
      type: "snapshot",
      tick,
      ack: tick,
      me: 1,
      score: world.score,
      entities: [...world].map(stateOf),
    });
  }
  return frames;
}
export function hash() {
  let n = 2166136261;
  for (const c of JSON.stringify(fixture()))
    n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return (n >>> 0).toString(16);
}
