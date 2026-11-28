import { randomBytes } from "node:crypto";
import { binaryCodec, jsonCodec } from "@orbit/shared/codec.ts";
import {
  type Input,
  type Seq,
  type Snapshot,
  sequence,
  tickNumber,
} from "@orbit/shared/protocol.ts";
import { dt, stateOf } from "@orbit/shared/protocol.ts";
import { homing } from "@orbit/shared/sim/behaviors.ts";
import { Asteroid, Pickup } from "@orbit/shared/sim/objects.ts";
import { Ship } from "@orbit/shared/sim/ship.ts";
import { Vector2 } from "@orbit/shared/sim/vector.ts";
import { World } from "@orbit/shared/sim/world.ts";
import type { WebSocket } from "ws";
import { Bot } from "./bot.ts";
import { traffic } from "./ops.ts";
import { recordStep } from "./tick-cost.ts";
export class Match {
  peers = new Map<
    WebSocket,
    { slot: number; queue: Input[]; ack: Seq; last: Seq; json: boolean }
  >();
  timer?: NodeJS.Timeout;
  target = 0;
  seed: number;
  world: World;
  tick = 0;
  duration = 0;
  jitter = 0;
  bots: Bot[] = [];
  samples: number[] = [];
  addBots(count: number) {
    for (let i = 0; i < count && this.bots.length < 8; i++) {
      const spot = this.world.safeSpot();
      if (!spot) break;
      const bot = new Bot(9 + this.bots.length);
      this.world.spawn(new Ship(spot)).slot = bot.slot;
      this.bots.push(bot);
    }
    return this.bots.length;
  }
  constructor(arena: string) {
    this.seed = process.env.BENCH_SEED
      ? Number(process.env.BENCH_SEED)
      : randomBytes(4).readUInt32LE();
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
  add(s: WebSocket, json: boolean) {
    let slot = 1;
    while ([...this.peers.values()].some((p) => p.slot === slot)) slot++;
    const spawn = this.peers.size
      ? this.world.safeSpot()
      : new Vector2(480, 270);
    if (!spawn) {
      s.close(1013, "no safe spawn");
      return;
    }
    const ship = this.world.spawn(new Ship(spawn));
    ship.slot = slot;
    this.peers.set(s, {
      slot,
      queue: [],
      ack: sequence.parse(0),
      last: sequence.parse(0),
      json,
    });
    s.send(
      JSON.stringify({ v: 0, type: "welcome", seed: this.seed, me: slot }),
    );
    if (this.peers.size === 1) {
      this.target = performance.now() + dt * 1000;
      this.schedule();
    }
  }
  remove(s: WebSocket) {
    const p = this.peers.get(s);
    if (!p) return;
    this.world.removePilot(p.slot);
    this.peers.delete(s);
    if (!this.peers.size) clearTimeout(this.timer);
  }
  input(s: WebSocket, m: Input) {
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
        const inputs = new Map<number, Input>();
        for (const p of this.peers.values()) {
          const m = p.queue.shift();
          if (m) {
            p.ack = m.seq;
            inputs.set(p.slot, m);
          }
        }
        for (const bot of this.bots)
          inputs.set(bot.slot, bot.input(this.world, this.tick + 1));
        this.world.step(dt, inputs);
        this.tick++;
        const entities = [...this.world].map(stateOf);
        for (const [s, p] of this.peers) {
          if (s.readyState !== 1 || s.bufferedAmount > 65536) continue;
          const snap: Snapshot = {
            v: 1,
            type: "snapshot",
            tick: tickNumber.parse(this.tick),
            ack: p.ack,
            me: p.slot,
            score: this.world.score,
            entities,
          };
          const frame = p.json
            ? jsonCodec.encode(snap)
            : binaryCodec.encode(snap);
          traffic(
            typeof frame === "string"
              ? Buffer.byteLength(frame)
              : frame.byteLength,
          );
          s.send(frame);
        }
        const end = performance.now();
        this.duration = end - start;
        recordStep(start, end);
        this.samples[this.tick % 2048] = this.duration;
        this.target += 1000 * dt;
        if (this.target < start - 200) this.target = start + 1000 * dt;
        if (this.peers.size) this.schedule();
      },
      Math.max(0, this.target - performance.now()),
    );
  }
}
