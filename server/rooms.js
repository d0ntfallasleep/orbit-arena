import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { join } from "node:path";
import { matchLog } from "./replay.js";
export class Room extends EventEmitter {
  players = new Map();
  constructor(info, dir) {
    super();
    Object.assign(this, info);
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
  record(type, data) {
    const event = { t: Date.now(), type, ...data };
    this.emit("event", event);
    this.emit(type, event);
  }
  join(socket, name) {
    const id = randomUUID();
    this.players.set(id, { socket, name });
    this.record("join", { id, name });
    return id;
  }
  leave(id) {
    if (!this.players.delete(id)) return;
    this.record("leave", { id });
    if (!this.players.size) this.emit("empty");
  }
  chat(id, text) {
    this.record("chat", { id, name: this.players.get(id).name, text });
  }
}
export class RoomManager {
  rooms = new Map();
  writes = new Set();
  constructor(dir) {
    this.dir = dir;
  }
  create(name, arena, id = randomUUID()) {
    if (this.rooms.size >= 32) throw Error("Ліміт кімнат");
    const room = new Room({ id, name, arena }, this.dir);
    this.rooms.set(id, room);
    room.once("empty", () => this.remove(room));
    const done = room.log.finished
      .catch((e) => {
        console.error("match log:", e.message);
        this.rooms.delete(room.id);
        for (const { socket } of room.players.values())
          socket.close(1011, "log unavailable");
      })
      .finally(() => this.writes.delete(done));
    this.writes.add(done);
    return room;
  }
  remove(room) {
    if (this.rooms.get(room.id) === room) this.rooms.delete(room.id);
    room.log.input.end();
  }
  async close() {
    for (const room of this.rooms.values()) this.remove(room);
    await Promise.all(this.writes);
  }
}
