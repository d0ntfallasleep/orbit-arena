import {
  type EntityId,
  type EntityState,
  type Input,
  type Seq,
  type ServerMessage,
  type Snapshot,
  sequence,
} from "@orbit/shared/protocol.ts";
import type { Bus, GameEvents } from "../bus.ts";
import { element } from "../dom.ts";
import type { createInput } from "../input.ts";
import type { createRenderer } from "../render/draw.ts";
import type { connect } from "./connection.ts";
import { reconcile } from "./reconcile.ts";
import * as timing from "./timing.ts";
type Shot = {
  kind: "bullet";
  shot: Seq;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
};
import { dt } from "@orbit/shared/protocol.ts";
import { between, height, width, wrap } from "@orbit/shared/sim/arena.ts";
import { integrate } from "@orbit/shared/sim/ship.ts";
const delta = (a: number, b: number, n: number) =>
  wrap(b - a + n / 2, n) - n / 2;
function mix(a: EntityState, b: EntityState, f: number) {
  return {
    ...b,
    x: between(a.x, b.x, f, width),
    y: between(a.y, b.y, f, height),
    angle: between(a.angle, b.angle, f, Math.PI * 2),
  };
}
export function networkGame(
  draw: ReturnType<typeof createRenderer>,
  input: ReturnType<typeof createInput>,
  bus: Bus<GameEvents>,
) {
  const panel = element("#network", HTMLElement);
  const graph = element("#hud", HTMLElement);
  const predict = element("[name=predict]", HTMLInputElement, panel);
  const delay = element("[name=interp]", HTMLInputElement, panel);
  let pending: Input[] = [];
  let history: Snapshot[] = [];
  let shots: Shot[] = [];
  let local: EntityState | null = null;
  let me = 0;
  let seq = 0;
  let correction = 0;
  let dx = 0;
  let dy = 0;
  let seqFire = -100;
  let link: ReturnType<typeof connect>;
  let handle: number;
  let last = performance.now();
  let acc = 0;
  let ping = last;
  let meter = last;
  let bytes = 0;
  let bandwidth = 0;
  let rtt = 0;
  let clock = 0;
  const sounds = new Set<EntityId>();
  let lastHp = 0;
  function message(m: ServerMessage, size = 0) {
    bytes += size;
    if (m.type === "welcome") {
      pending = [];
      history = [];
      shots = [];
      local = null;
      seq = 0;
      seqFire = -100;
      me = m.me;
      dx = 0;
      dy = 0;
      clock = 0;
      sounds.clear();
      return;
    }
    if (m.type === "pong") {
      rtt = performance.now() - m.t;
      return;
    }
    if (
      m.type !== "snapshot" ||
      (history.length && m.tick <= (history.at(-1)?.tick ?? 0))
    )
      return;
    const now = performance.now();
    const origin = now - m.tick * dt * 1000 - rtt / 2;
    clock = clock ? Math.min(clock + 0.3, origin) : origin;
    history.push(m);
    if (history.length > 64) history.shift();
    for (const e of m.entities) {
      if (e.kind === "explosion" && !sounds.has(e.id)) {
        bus.emit("exploded", undefined);
        sounds.add(e.id);
      }
      if (e.kind === "bullet" && !sounds.has(e.id)) {
        if (e.slot !== me || !predict.checked) bus.emit("fired", undefined);
        sounds.add(e.id);
      }
    }
    for (const id of sounds)
      if (!m.entities.some((e) => e.id === id)) sounds.delete(id);
    const own = m.entities.find((e) => e.kind === "ship" && e.slot === me);
    pending = pending.filter((cmd) => cmd.seq > m.ack);
    const confirmed = new Set(
      m.entities
        .filter((e) => e.kind === "bullet" && e.slot === me)
        .map((e) => e.shot),
    );
    shots = shots.filter((s) => !confirmed.has(s.shot) && s.shot > m.ack);
    if (!own) {
      local = null;
      return;
    }
    if (lastHp > own.hp) bus.emit("hit", undefined);
    lastHp = own.hp;
    timing.start("reconcile");
    const state = reconcile(own, predict.checked ? pending : [], m.ack);
    timing.end("reconcile");
    if (local && local.id === own.id && predict.checked) {
      const x = delta(state.x, local.x, width);
      const y = delta(state.y, local.y, height);
      correction = Math.hypot(x, y);
      dx += x;
      dy += y;
    } else {
      dx = 0;
      dy = 0;
      correction = 0;
    }
    local = state;
  }
  function step() {
    if (!me || !history.length || !link.ready()) return;
    const left = input.isDown("KeyA") || input.isDown("ArrowLeft");
    const right = input.isDown("KeyD") || input.isDown("ArrowRight");
    const tap = input.justPressed("Space");
    const cmd: Input = {
      type: "input",
      v: 1,
      seq: sequence.parse(++seq),
      turn: right === left ? 0 : right ? 1 : -1,
      thrust: input.isDown("KeyW") || input.isDown("ArrowUp"),
      fire: tap || input.isDown("Space"),
    };
    bytes += link.packet(cmd);
    pending.push(cmd);
    if (pending.length > 150) pending.shift();
    if (!local || !predict.checked) return;
    local = { ...local, ...integrate(local, cmd, dt) };
    if (cmd.fire && seq - seqFire >= 7) {
      seqFire = seq;
      const c = Math.cos(local.angle);
      const s = Math.sin(local.angle);
      shots.push({
        kind: "bullet",
        shot: cmd.seq,
        x: local.x + 18 * c,
        y: local.y + 18 * s,
        vx: local.vx + 380 * c,
        vy: local.vy + 380 * s,
        angle: local.angle,
      });
      bus.emit("fired", undefined);
    }
    for (const b of shots) {
      b.x = wrap(b.x + b.vx * dt, width);
      b.y = wrap(b.y + b.vy * dt, height);
    }
  }
  const particles = [
    { pos: { x: 0, y: 0 } },
    { pos: { x: 5, y: 5 } },
    { pos: { x: -5, y: -5 } },
  ];
  const drawable: import("../render/draw.ts").RenderEntity[] = [];
  function frame(now: number) {
    const elapsed = Math.max(0, now - last);
    last = now;
    acc += Math.min(elapsed, 150);
    while (acc >= dt * 1000) {
      timing.start("simulate");
      step();
      timing.end("simulate");
      acc -= dt * 1000;
    }
    if (now - ping >= 1000 && link?.ready()) {
      ping = now;
      link.ping(now);
    }
    if (now - meter >= 1000) {
      bandwidth = Math.round((bytes * 1000) / (now - meter));
      meter = now;
      bytes = 0;
    }
    if (history.length) {
      const snap = history.at(-1);
      if (!snap) return;
      const target = (now - clock - Number(delay.value)) / (dt * 1000);
      const a = history.findLast((s) => s.tick <= target) ?? history[0] ?? snap;
      const b = history.find((s) => s.tick > target) ?? a;
      const f =
        b === a
          ? 0
          : Math.max(0, Math.min(1, (target - a.tick) / (b.tick - a.tick)));
      const scene: (Shot | (EntityState & { player?: boolean }))[] = [];
      for (const e of a.entities) {
        if (e.kind === "ship" && e.slot === me) continue;
        if (e.kind === "bullet" && e.slot === me && predict.checked) continue;
        const next = b.entities.find((other) => other.id === e.id);
        scene.push(next ? mix(e, next, f) : e);
      }
      if (predict.checked)
        scene.push(
          ...snap.entities.filter((e) => e.kind === "bullet" && e.slot === me),
          ...shots,
        );
      if (local)
        scene.push({
          ...local,
          x: local.x + dx,
          y: local.y + dy,
          player: true,
        });
      const decay = Math.exp(-elapsed / 35);
      dx *= decay;
      dy *= decay;
      for (const [i, e] of scene.entries()) {
        let item = drawable[i];
        if (!item) {
          const pos = { x: 0, y: 0 };
          item = {
            kind: e.kind,
            pos,
            previous: pos,
            angle: 0,
            previousAngle: 0,
            radius: 0,
            particles,
          };
          drawable.push(item);
        }
        item.kind = e.kind;
        item.pos.x = e.x;
        item.pos.y = e.y;
        item.angle = e.angle;
        item.previousAngle = e.angle;
        item.radius = e.kind === "bullet" ? 3 : 18;
        item.player = "player" in e && !!e.player;
        item.thrust = "thrust" in e && e.thrust;
        item.steer = "steer" in e && e.steer;
        item.shield = "shield" in e ? e.shield : 0;
      }
      drawable.length = scene.length;
      timing.start("render");
      draw(drawable, 1);
      timing.end("render");
      element("#score", HTMLElement).textContent =
        `Очки: ${snap.score} · HP: ${local?.hp ?? 0}/3 · Щит: ${(local?.shield ?? 0).toFixed(1)} с`;
      graph.textContent = `RTT ${Math.round(rtt)} мс · вік ${Math.round(Math.max(0, now - clock - snap.tick * dt * 1000))} мс · ${bandwidth} Б/с · черга ${pending.length} · поправка ${correction.toFixed(2)} · буфер ${delay.value} мс`;
    }
    handle = requestAnimationFrame(frame);
  }
  return {
    message,
    start(connection: ReturnType<typeof connect>) {
      link = connection;
      panel.hidden = false;
      handle = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(handle);
      panel.hidden = true;
    },
  };
}
