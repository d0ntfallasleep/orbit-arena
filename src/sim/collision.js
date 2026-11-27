import { offset } from "./behaviors.js";

export function* collisions(world) {
  const entities = [...world].filter((e) => e.kind !== "explosion");
  for (let i = 0; i < entities.length; i++) {
    const a = entities[i];
    for (let j = i + 1; j < entities.length; j++) {
      const b = entities[j];
      if (
        a.alive &&
        b.alive &&
        offset(a.pos, b.pos).length() <= a.radius + b.radius
      )
        yield [a, b];
    }
  }
}
export function resolve(world, a, b) {
  const bullet = a.kind === "bullet" ? a : b;
  const target = bullet === a ? b : a;
  const ship = a.kind === "ship" ? a : b;
  const other = ship === a ? b : a;
  if (
    bullet.kind === "bullet" &&
    bullet.owner !== target.id &&
    ["ship", "asteroid"].includes(target.kind)
  ) {
    world.despawn(bullet.id);
    world.dispatchEvent(new CustomEvent("hit", { detail: target.id }));
    if (target.kind === "ship") {
      target.hit();
      if (target.hp > 0) return;
    }
    if (world.get(bullet.owner)?.player) {
      world.score += target.kind === "ship" ? 5 : 1;
      world.dispatchEvent(new CustomEvent("score", { detail: world.score }));
    }
    world.destroy(target);
  } else if (ship.kind === "ship" && other.kind === "pickup") {
    other.effect(ship);
    world.despawn(other.id);
  } else if (ship.kind === "ship" && other.kind === "asteroid") {
    ship.hit();
    world.dispatchEvent(new CustomEvent("hit", { detail: ship.id }));
    world.destroy(other);
    if (ship.hp === 0) world.destroy(ship);
  }
}
