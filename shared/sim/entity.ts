import {
  type EntityId,
  type EntityState,
  type Seq,
  entityId,
} from "../protocol.ts";
import type { Asteroid, Bullet, Explosion, Pickup } from "./objects.ts";
import type { Ship } from "./ship.ts";
export type Kind = EntityState["kind"];
export type GameEntity = Bullet | Asteroid | Explosion | Pickup | Ship;
export type Controls = {
  turn: number;
  thrust: boolean;
  fire: boolean;
  seq?: Seq;
};
import { height, width, wrap } from "./arena.ts";
import { Vector2 } from "./vector.ts";
export class Entity<K extends Kind> {
  id: EntityId;
  readonly kind: K;
  pos: Vector2;
  vel: Vector2;
  readonly radius: number;
  slot?: number;
  angle: number;
  alive: boolean;
  previous: Vector2;
  previousAngle: number;
  static #id = 0;
  constructor(kind: K, pos: Vector2, radius: number, vel = new Vector2()) {
    this.id = entityId.parse(++Entity.#id);
    this.kind = kind;
    this.pos = pos;
    this.vel = vel;
    this.radius = radius;
    this.angle = 0;
    this.alive = true;
    this.previous = pos;
    this.previousAngle = 0;
  }
  update(dt: number, _world?: import("./world.ts").World, _input?: Controls) {
    const p = this.pos.add(this.vel.scale(dt));
    this.pos = new Vector2(wrap(p.x, width), wrap(p.y, height));
  }
}
