import { type EntityId, sequence } from "../protocol.ts";
import { height, width } from "./arena.ts";
import type { Steer } from "./behaviors.ts";
import { shield } from "./behaviors.ts";
import { Entity } from "./entity.ts";
import type { Ship } from "./ship.ts";
import { Vector2 } from "./vector.ts";
import type { World } from "./world.ts";
export class Bullet extends Entity<"bullet"> {
  owner: EntityId;
  shot = sequence.parse(0);
  pilot = 0;
  ttl: number;
  steer: Steer | null;
  constructor(
    pos: Vector2,
    vel: Vector2,
    owner: EntityId,
    steer: Steer | null = null,
  ) {
    super("bullet", pos, 3, vel);
    this.owner = owner;
    this.ttl = 1.6;
    this.steer = steer;
  }
  update(dt: number, world: World) {
    this.ttl -= dt;
    if (this.ttl <= 0) {
      world.despawn(this.id);
      return;
    }
    this.steer?.(this, world, dt);
    super.update(dt);
  }
}
export class Asteroid extends Entity<"asteroid"> {
  steer: Steer | null;
  constructor(pos: Vector2, vel: Vector2, steer: Steer | null = null) {
    super("asteroid", pos, 18, vel);
    this.steer = steer;
  }
  update(dt: number, world: World) {
    this.steer?.(this, world, dt);
    const next = this.pos.add(this.vel.scale(dt));
    const r = this.radius;
    this.vel = new Vector2(
      next.x < r || next.x > width - r ? -this.vel.x : this.vel.x,
      next.y < r || next.y > height - r ? -this.vel.y : this.vel.y,
    );
    this.pos = new Vector2(
      Math.max(r, Math.min(width - r, next.x)),
      Math.max(r, Math.min(height - r, next.y)),
    );
  }
}
export class Pickup extends Entity<"pickup"> {
  effect: (ship: Ship) => void;
  constructor(pos: Vector2, effect = shield) {
    super("pickup", pos, 12);
    this.effect = effect;
  }
}
export class Explosion extends Entity<"explosion"> {
  ttl: number;
  particles = Array.from({ length: 12 }, () => ({
    pos: { x: 0, y: 0 },
    vx: 0,
    vy: 0,
  }));
  constructor(pos: Vector2, random: () => number) {
    super("explosion", pos, 0);
    this.ttl = 0.4;
    this.reset(pos, random);
  }
  reset(pos: Vector2, random: () => number) {
    this.pos = pos;
    this.previous = pos;
    this.alive = true;
    this.ttl = 0.4;
    for (const [i, p] of this.particles.entries()) {
      const speed = 40 + random() * 65;
      const angle = (i * Math.PI) / 6;
      p.pos.x = 0;
      p.pos.y = 0;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
    }
  }
  update(dt: number, world: World) {
    this.ttl -= dt;
    for (const p of this.particles) {
      p.pos.x += p.vx * dt;
      p.pos.y += p.vy * dt;
    }
    if (this.ttl <= 0) world.despawn(this.id);
  }
}
