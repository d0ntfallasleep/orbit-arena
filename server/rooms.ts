import {
  type RoomInfo,
  type ServerMessage,
  unreachable,
} from "@orbit/shared/protocol.ts";
import type { WebSocket } from "ws";
import type { Match } from "./match.ts";
import { log } from "./ops.ts";
type Chat = Omit<Extract<ServerMessage, { type: "chat" }>, "v">;
type Join = { type: "join"; id: string; name: string; t: number };
type Leave = { type: "leave"; id: string; t: number };
type RoomEvent = Chat | Join | Leave;
type RoomEvents = {
  event: [RoomEvent];
  chat: [Chat];
  join: [Join];
  leave: [Leave];
  empty: [];
};
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { join } from "node:path";
import { matchLog } from "./replay.ts";
export class Room extends EventEmitter<RoomEvents> {
  id: string;
  name: string;
  arena: RoomInfo["arena"];
  busy = false;
  match?: Match;
  replayId: string;
  log: ReturnType<typeof matchLog>;
  players = new Map<string, { socket: WebSocket; name: string }>();
  constructor(info: Pick<RoomInfo, "id" | "name" | "arena">, dir: string) {
    super();
    this.id = info.id;
    this.name = info.name;
    this.arena = info.arena;
    this.replayId = `${this.id}-${Date.now()}-${randomUUID().slice(0, 8)}`;
    this.log = matchLog(join(dir, `${this.replayId}.ndjson`));
    this.on("event", (event) => {
      if (!this.log.input.write(event)) this.busy = true;
    });
    this.log.input.on("drain", () => {
      this.busy = false;
    });
  }
  info() {
    return {
      id: this.id,
      name: this.name,
      arena: this.arena,
      players: this.players.size,
      replay: this.replayId,
    };
  }
  record(event: RoomEvent) {
    this.emit("event", event);
    switch (event.type) {
      case "join":
        this.emit("join", event);
        break;
      case "leave":
        this.emit("leave", event);
        break;
      case "chat":
        this.emit("chat", event);
        break;
      default:
        unreachable(event);
    }
  }
  join(socket: WebSocket, name: string) {
    const id = randomUUID();
    this.players.set(id, { socket, name });
    this.record({ type: "join", t: Date.now(), id, name });
    return id;
  }
  leave(id: string) {
    if (!this.players.delete(id)) return;
    this.record({ type: "leave", t: Date.now(), id });
    if (!this.players.size) this.emit("empty");
  }
  chat(id: string, text: string) {
    const player = this.players.get(id);
    if (player)
      this.record({ type: "chat", t: Date.now(), id, name: player.name, text });
  }
}
export class RoomManager {
  rooms = new Map<string, Room>();
  dir: string;
  writes = new Set<Promise<void>>();
  constructor(dir: string) {
    this.dir = dir;
  }
  create(name: string, arena: RoomInfo["arena"], id: string = randomUUID()) {
    if (this.rooms.size >= 32) throw Error("Ліміт кімнат");
    const room = new Room({ id, name, arena }, this.dir);
    this.rooms.set(id, room);
    room.once("empty", () => this.remove(room));
    const done = room.log.finished
      .catch((e) => {
        log.error({ roomId: room.id, err: e }, "match log");
        this.rooms.delete(room.id);
        for (const { socket } of room.players.values())
          socket.close(1011, "log unavailable");
      })
      .finally(() => this.writes.delete(done));
    this.writes.add(done);
    return room;
  }
  remove(room: Room) {
    if (this.rooms.get(room.id) === room) this.rooms.delete(room.id);
    room.log.input.end();
  }
  async close() {
    for (const room of this.rooms.values()) this.remove(room);
    await Promise.all(this.writes);
  }
}
