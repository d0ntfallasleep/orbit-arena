import { type Seq, sequence } from "../protocol.ts";
import { height, width, wrap } from "./arena.ts";
import type { Controls } from "./entity.ts";
import type { World } from "./world.ts";
export function newShip() {
  return { x: width / 2, y: height / 2, vx: 0, vy: 0, angle: 0, thrust: false };
}
export function integrate(
  ship: { x: number; y: number; vx: number; vy: number; angle: number },
  input: Pick<Controls, "turn" | "thrust">,
  dt: number,
) {
  const angle = wrap(ship.angle + input.turn * 3.4 * dt, Math.PI * 2);
  const acceleration = input.thrust ? 260 : 0;
  const drag = Math.exp(-0.7 * dt);
  let vx = (ship.vx + Math.cos(angle) * acceleration * dt) * drag;
  let vy = (ship.vy + Math.sin(angle) * acceleration * dt) * drag;
  const limit = Math.max(1, Math.hypot(vx, vy) / 300);
  vx /= limit;
  vy /= limit;
  return {
    x: Math.fround(wrap(ship.x + vx * dt, width)),
    y: Math.fround(wrap(ship.y + vy * dt, height)),
    vx: Math.fround(vx),
    vy: Math.fround(vy),
    angle: Math.fround(angle),
    thrust: input.thrust,
  };
}

import { homing } from "./behaviors.ts";
import { Entity } from "./entity.ts";
import { Bullet } from "./objects.ts";
import { Vector2 } from "./vector.ts";
export class Ship extends Entity<"ship"> {
  player: boolean;
  shield: number;
  cooldown: number;
  thrust: boolean;
  seq?: Seq;
  #hp = 3;
  constructor(pos: Vector2, player = true) {
    super("ship", pos, 12);
    this.player = player;
    this.shield = 0;
    this.cooldown = player ? 0 : 1;
    this.thrust = false;
  }
  get hp() {
    return this.#hp;
  }
  hit() {
    if (this.shield <= 0) this.#hp = Math.max(0, this.#hp - 1);
  }
  fire(world: World) {
    if (!this.alive || this.cooldown > 0) return;
    const nose = Vector2.fromAngle(this.angle);
    const steer = this.player
      ? homing(
          (e) =>
            e.kind === "asteroid" || (e.kind === "ship" && e.id !== this.id),
          1.6,
        )
      : null;
    const bullet = world.spawn(
      new Bullet(
        this.pos.add(nose.scale(18)),
        this.vel.add(nose.scale(380)),
        this.id,
        steer,
      ),
    );
    bullet.shot = this.seq ?? sequence.parse(0);
    bullet.pilot = this.slot ?? 0;
    world.dispatchEvent(new CustomEvent("fired", { detail: this.id }));
    this.cooldown = this.player ? 0.22 : 1.8;
  }
  update(dt: number, world: World, input: Controls) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.shield = Math.max(0, this.shield - dt);
    const next = integrate(
      {
        x: this.pos.x,
        y: this.pos.y,
        vx: this.vel.x,
        vy: this.vel.y,
        angle: this.angle,
      },
      input,
      dt,
    );
    this.pos = new Vector2(next.x, next.y);
    this.vel = new Vector2(next.vx, next.vy);
    this.angle = next.angle;
    this.thrust = next.thrust;
    this.seq = input.seq;
    if (input.fire) this.fire(world);
  }
}
