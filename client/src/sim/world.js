import { height, width } from "./arena.js";
import { offset } from "./behaviors.js";
import { collisions, resolve } from "./collision.js";
import { Explosion } from "./objects.js";
import { Ship } from "./ship.js";
import { Vector2 } from "./vector.js";
const idle = { turn: 0, thrust: false, fire: false };
export class World extends EventTarget {
  #entities = new Map();
  #respawns = [];
  score = 0;
  spawn(e) {
    this.#entities.set(e.id, e);
    return e;
  }
  get(id) {
    return this.#entities.get(id);
  }
  despawn(id) {
    const e = this.get(id);
    if (e) e.alive = false;
  }
  [Symbol.iterator]() {
    return this.#entities.values();
  }
  *ofKind(kind) {
    for (const e of this) if (e.alive && e.kind === kind) yield e;
  }
  destroy(e) {
    this.despawn(e.id);
    this.spawn(new Explosion(e.pos));
    this.dispatchEvent(new CustomEvent("exploded", { detail: e.id }));
    if (e.kind === "ship") this.#respawns.push({ player: e.player, left: 2 });
  }
  safeSpot() {
    const candidates = [];
    for (let x = 60; x < width; x += 100)
      for (let y = 60; y < height; y += 90) {
        const spot = new Vector2(x, y);
        if (
          [...this].every(
            (e) =>
              !e.alive ||
              e.kind === "explosion" ||
              offset(e.pos, spot).length() > e.radius + 55,
          )
        )
          candidates.push(spot);
      }
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  step(dt, input = idle) {
    for (const pending of this.#respawns) {
      pending.left -= dt;
      if (pending.left > 1e-9) continue;
      const spot = this.safeSpot();
      if (!spot) continue;
      this.spawn(new Ship(spot, pending.player));
      pending.done = true;
    }
    this.#respawns = this.#respawns.filter((p) => !p.done);
    const player = [...this.ofKind("ship")].find((s) => s.player);
    // Нові кулі починають рух із наступного кроку.
    for (const e of [...this]) {
      if (!e.alive) continue;
      e.previous = e.pos;
      e.previousAngle = e.angle;
      let controls = input;
      if (e.kind === "ship" && !e.player) {
        controls = idle;
        if (player) {
          const d = offset(e.pos, player.pos);
          e.angle = Math.atan2(d.y, d.x);
          controls = { ...idle, fire: true };
        }
      }
      e.update(dt, this, controls);
    }
    for (const [a, b] of collisions(this)) resolve(this, a, b);
    for (const e of this) if (!e.alive) this.#entities.delete(e.id);
  }
}
