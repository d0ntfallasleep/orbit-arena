import { height, width } from "./arena.js";
import { shield } from "./behaviors.js";
import { Entity } from "./entity.js";
import { Vector2 } from "./vector.js";
export class Bullet extends Entity {
  constructor(pos, vel, owner, steer = null) {
    super("bullet", pos, 3, vel);
    this.owner = owner;
    this.ttl = 1.6;
    this.steer = steer;
  }
  update(dt, world) {
    this.ttl -= dt;
    if (this.ttl <= 0) {
      world.despawn(this.id);
      return;
    }
    this.steer?.(this, world, dt);
    super.update(dt);
  }
}
export class Asteroid extends Entity {
  constructor(pos, vel, steer = null) {
    super("asteroid", pos, 18, vel);
    this.steer = steer;
  }
  update(dt, world) {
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
export class Pickup extends Entity {
  constructor(pos, effect = shield) {
    super("pickup", pos, 12);
    this.effect = effect;
  }
}
export class Explosion extends Entity {
  constructor(pos, random) {
    super("explosion", pos, 0);
    this.ttl = 0.4;
    this.particles = Array.from({ length: 12 }, (_, i) => ({
      pos: new Vector2(),
      vel: Vector2.fromAngle((i * Math.PI) / 6).scale(40 + random() * 65),
    }));
  }
  update(dt, world) {
    this.ttl -= dt;
    for (const p of this.particles) p.pos = p.pos.add(p.vel.scale(dt));
    if (this.ttl <= 0) world.despawn(this.id);
  }
}
