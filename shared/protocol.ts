import { z } from "zod";
import type { GameEntity } from "./sim/entity.ts";
export const dt = 1 / 30;
const uint = z.number().int().min(0).max(0xffffffff);
export const entityId = uint.positive().brand<"EntityId">();
export const tickNumber = uint.brand<"Tick">();
export const sequence = uint.brand<"Seq">();
export type EntityId = z.infer<typeof entityId>;
export type Tick = z.infer<typeof tickNumber>;
export type Seq = z.infer<typeof sequence>;
const text = (n: number) => z.string().max(n).trim().min(1);
const arena = z.enum(["orbit", "belt"]);
export const newRoom = z.strictObject({ name: text(48), arena });
export const roomSchema = newRoom.extend({
  id: text(64),
  players: z.number().int().min(0).max(8),
  replay: text(100),
});
export type RoomInfo = z.infer<typeof roomSchema>;
export const inputSchema = z.strictObject({
  v: z.literal(1),
  type: z.literal("input"),
  seq: uint.positive().brand<"Seq">(),
  turn: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  thrust: z.boolean(),
  fire: z.boolean(),
});
export type Input = z.infer<typeof inputSchema>;
export const clientSchema = z.discriminatedUnion("type", [
  inputSchema,
  z.strictObject({
    v: z.literal(0),
    type: z.literal("join"),
    room: text(64),
    name: text(24),
    codec: z.enum(["binary", "json"]).optional(),
  }),
  z.strictObject({ v: z.literal(0), type: z.literal("chat"), text: text(240) }),
  z.strictObject({ v: z.literal(0), type: z.literal("leave") }),
  z.strictObject({
    v: z.literal(0),
    type: z.literal("ping"),
    t: z.number().nonnegative(),
  }),
]);
export type ClientMessage = z.infer<typeof clientSchema>;
const common = z.object({
  id: entityId,
  slot: z.number().int().min(0).max(16),
  shot: sequence,
  x: z.number(),
  y: z.number(),
  vx: z.number(),
  vy: z.number(),
  angle: z.number(),
  hp: z.number().int().min(0).max(3),
  shield: z.number().min(0).max(4),
  thrust: z.boolean(),
  steer: z.boolean(),
});
const entitySchema = z
  .discriminatedUnion("kind", [
    common.extend({ kind: z.literal("ship") }),
    common.extend({ kind: z.literal("bullet") }),
    common.extend({ kind: z.literal("asteroid") }),
    common.extend({ kind: z.literal("pickup") }),
    common.extend({ kind: z.literal("explosion") }),
  ])
  .readonly();
export type EntityState = Readonly<z.infer<typeof entitySchema>>;
export const kinds: EntityState["kind"][] = [
  "ship",
  "bullet",
  "asteroid",
  "pickup",
  "explosion",
];
export const snapshotSchema = z
  .object({
    v: z.literal(1),
    type: z.literal("snapshot"),
    tick: tickNumber,
    ack: sequence,
    me: z.number().int().min(1).max(8),
    score: uint,
    entities: z.array(entitySchema).max(65535).readonly(),
  })
  .readonly();
export type Snapshot = z.infer<typeof snapshotSchema>;
export const serverSchema = z.union([
  snapshotSchema,
  z.discriminatedUnion("type", [
    z.object({
      v: z.literal(0),
      type: z.literal("welcome"),
      seed: uint,
      me: z.number().int().min(1).max(8),
    }),
    z.object({
      v: z.literal(0),
      type: z.literal("roster"),
      names: z.array(text(24)).max(8),
      replay: text(100),
    }),
    z.object({
      v: z.literal(0),
      type: z.literal("chat"),
      id: text(64),
      name: text(24),
      text: text(240),
      t: z.number(),
    }),
    z.object({ v: z.literal(0), type: z.literal("shutdown") }),
    z.object({ v: z.literal(0), type: z.literal("pong"), t: z.number() }),
  ]),
]);
export type ServerMessage = z.infer<typeof serverSchema>;
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
export function parseClientMessage(data: unknown): Result<ClientMessage> {
  try {
    const r = clientSchema.safeParse(
      typeof data === "string" ? JSON.parse(data) : data,
    );
    return r.success
      ? { ok: true, value: r.data }
      : { ok: false, error: "invalid message" };
  } catch {
    return { ok: false, error: "invalid JSON" };
  }
}
export function unreachable(value: never): never {
  throw Error(`Unexpected variant: ${String(value)}`);
}
export function stateOf(e: GameEntity): EntityState {
  return {
    id: e.id,
    kind: e.kind,
    slot: e.slot ?? (e.kind === "bullet" ? e.pilot : 0),
    shot: e.kind === "bullet" ? e.shot : sequence.parse(0),
    x: e.pos.x,
    y: e.pos.y,
    vx: e.vel.x,
    vy: e.vel.y,
    angle: e.angle,
    hp: e.kind === "ship" ? e.hp : 0,
    shield: e.kind === "ship" ? e.shield : 0,
    thrust: e.kind === "ship" && e.thrust,
    steer: (e.kind === "asteroid" || e.kind === "bullet") && !!e.steer,
  };
}
