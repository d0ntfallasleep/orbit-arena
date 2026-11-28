import { type EntityId, entityId, sequence } from "../protocol.ts";
import type { Controls, GameEntity, Kind } from "./entity.ts";
function isKind<K extends Kind>(
  e: GameEntity,
  k: K,
): e is Extract<GameEntity, { kind: K }> {
  return e.kind === k;
}
import { randomFrom } from "../random.ts";
import { height, width } from "./arena.ts";
import { offset } from "./behaviors.ts";
import { collisions, resolve } from "./collision.ts";
import { Bullet, Explosion } from "./objects.ts";
import { Ship } from "./ship.ts";
import { Vector2 } from "./vector.ts";
const idle = { turn: 0, thrust: false, fire: false };
export class World extends EventTarget {
  #entities = new Map<EntityId, GameEntity>();
  #bullets: Bullet[] = [];
  #effects: Explosion[] = [];
  bullet(pos: Vector2, vel: Vector2, owner: EntityId, steer: Bullet["steer"]) {
    const reused = this.#bullets.pop();
    if (!reused) return this.spawn(new Bullet(pos, vel, owner, steer));
    reused.pos = pos;
    reused.previous = pos;
    reused.vel = vel;
    reused.alive = true;
    reused.ttl = 1.6;
    reused.angle = 0;
    reused.previousAngle = 0;
    reused.owner = owner;
    reused.steer = steer;
    reused.shot = sequence.parse(0);
    reused.pilot = 0;
    return this.spawn(reused);
  }
  random: () => number;
  #respawns: {
    player: boolean;
    slot?: number;
    left: number;
    done?: boolean;
  }[] = [];
  score = 0;
  nextId = 1;
  constructor(seed = 1) {
    super();
    this.random = randomFrom(seed);
  }
  removePilot(slot: number) {
    for (const e of this)
      if (e.slot === slot || (e.kind === "bullet" && e.pilot === slot))
        this.#entities.delete(e.id);
    this.#respawns = this.#respawns.filter((p) => p.slot !== slot);
  }
  spawn<T extends GameEntity>(e: T): T {
    e.id = entityId.parse(this.nextId++);
    e.pos = new Vector2(Math.fround(e.pos.x), Math.fround(e.pos.y));
    e.vel = new Vector2(Math.fround(e.vel.x), Math.fround(e.vel.y));
    this.#entities.set(e.id, e);
    return e;
  }
  get(id: EntityId) {
    return this.#entities.get(id);
  }
  despawn(id: EntityId) {
    const e = this.get(id);
    if (e) e.alive = false;
  }
  [Symbol.iterator]() {
    return this.#entities.values();
  }
  *ofKind<K extends Kind>(
    kind: K,
  ): Generator<Extract<GameEntity, { kind: K }>> {
    for (const e of this) if (e.alive && isKind(e, kind)) yield e;
  }
  destroy(e: GameEntity) {
    this.despawn(e.id);
    const effect = this.#effects.pop();
    if (effect) {
      effect.reset(e.pos, this.random);
      this.spawn(effect);
    } else this.spawn(new Explosion(e.pos, this.random));
    this.dispatchEvent(new CustomEvent("exploded", { detail: e.id }));
    if (e.kind === "ship")
      this.#respawns.push({ player: e.player, slot: e.slot, left: 2 });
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
    return candidates[Math.floor(this.random() * candidates.length)];
  }
  step(dt: number, input: Controls | Map<number, Controls> = idle) {
    for (const pending of this.#respawns) {
      pending.left -= dt;
      if (pending.left > 1e-9) continue;
      const spot = this.safeSpot();
      if (!spot) continue;
      const ship = this.spawn(new Ship(spot, pending.player));
      ship.slot = pending.slot;
      pending.done = true;
    }
    this.#respawns = this.#respawns.filter((p) => !p.done);
    const player = [...this.ofKind("ship")].find((s) => s.player);
    // Нові кулі починають рух із наступного кроку.
    for (const e of [...this]) {
      if (!e.alive) continue;
      e.previous = e.pos;
      e.previousAngle = e.angle;
      let controls =
        input instanceof Map ? (input.get(e.slot ?? 0) ?? idle) : input;
      if (e.kind === "ship" && !e.player) {
        controls = idle;
        if (player) {
          const d = offset(e.pos, player.pos);
          e.angle = Math.atan2(d.y, d.x);
          controls = { ...idle, fire: true };
        }
      }
      e.update(dt, this, controls);
      e.pos = new Vector2(Math.fround(e.pos.x), Math.fround(e.pos.y));
      e.vel = new Vector2(Math.fround(e.vel.x), Math.fround(e.vel.y));
      e.angle = Math.fround(e.angle);
    }
    for (const [a, b] of collisions(this)) resolve(this, a, b);
    for (const e of this)
      if (!e.alive) {
        this.#entities.delete(e.id);
        if (e.kind === "bullet" && this.#bullets.length < 256)
          this.#bullets.push(e);
        if (e.kind === "explosion" && this.#effects.length < 64)
          this.#effects.push(e);
      }
  }
}
