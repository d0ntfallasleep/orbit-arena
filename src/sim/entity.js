import { height, width, wrap } from "./arena.js";
import { Vector2 } from "./vector.js";
export class Entity {
  static #id = 0;
  constructor(kind, pos, radius, vel = new Vector2()) {
    this.id = ++Entity.#id;
    this.kind = kind;
    this.pos = pos;
    this.vel = vel;
    this.radius = radius;
    this.angle = 0;
    this.alive = true;
    this.previous = pos;
    this.previousAngle = 0;
  }
  update(dt) {
    const p = this.pos.add(this.vel.scale(dt));
    this.pos = new Vector2(wrap(p.x, width), wrap(p.y, height));
  }
}
