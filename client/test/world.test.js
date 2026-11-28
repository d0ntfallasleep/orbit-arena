import assert from "node:assert/strict";
import { homing } from "@orbit/shared/sim/behaviors.ts";
import { Asteroid, Bullet, Pickup } from "@orbit/shared/sim/objects.ts";
import { Ship } from "@orbit/shared/sim/ship.ts";
import { Vector2 } from "@orbit/shared/sim/vector.ts";
import { World } from "@orbit/shared/sim/world.ts";
import { test } from "vitest";
const dt = 1 / 60;
test("Вектори зберігають аргументи, нуль нормалізується", () => {
  const a = new Vector2(3, 4);
  const b = a.normalize();
  assert.equal(a.length(), 5);
  assert.equal(b.length(), 1);
  assert.deepEqual(new Vector2().normalize(), new Vector2());
});
test("Метод пострілу потребує корабля, куля успадковує швидкість і зникає за TTL", () => {
  const w = new World();
  const s = w.spawn(new Ship(new Vector2(100, 100)));
  s.cooldown = 0;
  s.vel = new Vector2(10, 0);
  const keys = new EventTarget();
  keys.addEventListener("bad", s.fire);
  keys.dispatchEvent(new Event("bad"));
  assert.equal([...w.ofKind("bullet")].length, 0);
  s.fire(w);
  const [b] = w.ofKind("bullet");
  assert.equal(b.vel.x, 390);
  assert.equal(b.pos.x, 118);
  for (let i = 0; i < 100; i++) w.step(dt);
  assert.equal(w.get(b.id), undefined);
});
test("Одна куля знищує один астероїд навіть через край", () => {
  const w = new World();
  const s = w.spawn(new Ship(new Vector2(300, 300)));
  for (let i = 0; i < 2; i++)
    w.spawn(new Asteroid(new Vector2(18, 100), new Vector2()));
  w.spawn(new Bullet(new Vector2(958, 100), new Vector2(), s.id));
  w.step(dt);
  assert.equal(w.score, 1);
  assert.equal([...w.ofKind("asteroid")].length, 1);
});
test("Щит діє після збору, знищений корабель повертається за 2 с", () => {
  const w = new World();
  const s = w.spawn(new Ship(new Vector2(120, 120)));
  w.spawn(new Pickup(s.pos));
  w.step(dt);
  s.hit();
  assert.equal(s.hp, 3);
  assert.equal([...w.ofKind("pickup")].length, 0);
  s.shield = 0;
  for (let i = 0; i < 3; i++) {
    w.spawn(new Bullet(s.pos, new Vector2(), -1));
    w.step(dt);
  }
  assert.equal(w.get(s.id), undefined);
  assert.equal([...w.ofKind("explosion")].length, 1);
  for (let i = 0; i < 119; i++) w.step(dt);
  assert.equal([...w.ofKind("ship")].length, 0);
  w.step(dt);
  const [next] = w.ofKind("ship");
  assert.equal(next.hp, 3);
  assert.notEqual(next.id, s.id);
});
test("Той самий homing повертає кулю та астероїд", () => {
  const w = new World();
  w.spawn(new Ship(new Vector2(150, 200)));
  const steer = homing((e) => e.kind === "ship", 1);
  for (const e of [
    new Bullet(new Vector2(100, 100), new Vector2(20, 0), 0, steer),
    new Asteroid(new Vector2(100, 100), new Vector2(20, 0), steer),
  ]) {
    e.update(dt, w);
    assert.ok(e.vel.y > 0);
  }
});
