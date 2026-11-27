import { height, width, wrap } from "./arena.js";
export function newShip() {
  return { x: width / 2, y: height / 2, vx: 0, vy: 0, angle: 0, thrust: false };
}
export function integrate(ship, input, dt) {
  const angle = wrap(ship.angle + input.turn * 3.4 * dt, Math.PI * 2);
  const acceleration = input.thrust ? 260 : 0;
  const drag = Math.exp(-0.7 * dt);
  let vx = (ship.vx + Math.cos(angle) * acceleration * dt) * drag;
  let vy = (ship.vy + Math.sin(angle) * acceleration * dt) * drag;
  const limit = Math.max(1, Math.hypot(vx, vy) / 300);
  vx /= limit;
  vy /= limit;
  return {
    x: wrap(ship.x + vx * dt, width),
    y: wrap(ship.y + vy * dt, height),
    vx,
    vy,
    angle,
    thrust: input.thrust,
  };
}
