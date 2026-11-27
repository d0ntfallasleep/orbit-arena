import { randomBytes } from "node:crypto";
import { encode } from "@orbit/shared/codec.js";
import { dt, stateOf } from "@orbit/shared/protocol.js";
import { homing } from "@orbit/shared/sim/behaviors.js";
import { Asteroid, Pickup } from "@orbit/shared/sim/objects.js";
import { Ship } from "@orbit/shared/sim/ship.js";
import { Vector2 } from "@orbit/shared/sim/vector.js";
import { World } from "@orbit/shared/sim/world.js";
export class Match {
  peers = new Map();
  tick = 0;
  duration = 0;
  jitter = 0;
  constructor(arena) {
    this.seed = randomBytes(4).readUInt32LE();
    this.world = new World(this.seed);
    this.world.spawn(
      new Asteroid(
        new Vector2(...(arena === "belt" ? [730, 365] : [660, 270])),
        new Vector2(-8, 0),
      ),
    );
    this.world.spawn(
      new Asteroid(
        new Vector2(180, 390),
        new Vector2(35, 15),
        homing((e) => e.kind === "ship", 0.9),
      ),
    );
    this.world.spawn(new Pickup(new Vector2(555, 270)));
    this.world.spawn(
      new Ship(
        new Vector2(...(arena === "belt" ? [240, 90] : [840, 110])),
        false,
      ),
    );
  }
  add(s, json) {
    let slot = 1;
    while ([...this.peers.values()].some((p) => p.slot === slot)) slot++;
    const spawn = this.peers.size
      ? this.world.safeSpot()
      : new Vector2(480, 270);
    const ship = this.world.spawn(new Ship(spawn));
    ship.slot = slot;
    this.peers.set(s, { slot, queue: [], ack: 0, last: 0, json });
    s.send(
      JSON.stringify({ v: 0, type: "welcome", seed: this.seed, me: slot }),
    );
    if (this.peers.size === 1) {
      this.target = performance.now() + dt * 1000;
      this.schedule();
    }
  }
  remove(s) {
    const p = this.peers.get(s);
    if (!p) return;
    this.world.removePilot(p.slot);
    this.peers.delete(s);
    if (!this.peers.size) clearTimeout(this.timer);
  }
  input(s, m) {
    const p = this.peers.get(s);
    if (!p || m.seq <= p.last) return;
    if (p.queue.length >= 30) {
      s.close(1008, "input queue");
      return;
    }
    p.last = m.seq;
    p.queue.push(m);
  }
  schedule() {
    this.timer = setTimeout(
      () => {
        const start = performance.now();
        this.jitter = start - this.target;
        const inputs = new Map();
        for (const p of this.peers.values()) {
          const m = p.queue.shift();
          if (m) {
            p.ack = m.seq;
            inputs.set(p.slot, m);
          }
        }
        this.world.step(dt, inputs);
        this.tick++;
        const entities = [...this.world].map(stateOf);
        for (const [s, p] of this.peers) {
          if (s.readyState !== 1 || s.bufferedAmount > 65536) continue;
          const snap = {
            v: 1,
            type: "snapshot",
            tick: this.tick,
            ack: p.ack,
            me: p.slot,
            score: this.world.score,
            entities,
          };
          s.send(p.json ? JSON.stringify(snap) : encode(snap));
        }
        this.duration = performance.now() - start;
        this.target += 1000 * dt;
        if (this.target < start - 200) this.target = start + 1000 * dt;
        if (this.peers.size) this.schedule();
      },
      Math.max(0, this.target - performance.now()),
    );
  }
}
