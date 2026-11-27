import { height, width, wrap } from "./arena.js";
import { Vector2 } from "./vector.js";
// Напрямок найкоротшим шляхом через край арени.
export function offset(from, to) {
  return new Vector2(
    wrap(to.x - from.x + width / 2, width) - width / 2,
    wrap(to.y - from.y + height / 2, height) - height / 2,
  );
}
export function homing(accept, turnRate) {
  return (entity, world, dt) => {
    let nearest = null;
    let distance = Number.POSITIVE_INFINITY;
    for (const other of world) {
      if (!other.alive || !accept(other)) continue;
      const delta = offset(entity.pos, other.pos);
      if (delta.length() < distance) {
        nearest = delta;
        distance = delta.length();
      }
    }
    if (!nearest || distance === 0) return;
    const angle = Math.atan2(entity.vel.y, entity.vel.x);
    const target = Math.atan2(nearest.y, nearest.x);
    const difference = wrap(target - angle + Math.PI, 2 * Math.PI) - Math.PI;
    const turn = Math.max(-turnRate * dt, Math.min(turnRate * dt, difference));
    entity.vel = entity.vel.rotate(turn);
  };
}
export function shield(ship) {
  ship.shield = 4;
}
