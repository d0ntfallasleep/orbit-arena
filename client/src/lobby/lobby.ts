import { type RoomInfo, roomSchema } from "@orbit/shared/protocol.ts";
import { fetchJson } from "../assets/loader.ts";
import { Bus } from "../bus.ts";
export class Lobby extends Bus<{
  rooms: RoomInfo[];
  error: Error;
  join: { room: RoomInfo; name: string };
}> {
  rooms: RoomInfo[] = [];
  controller: AbortController | null = null;
  timer?: ReturnType<typeof setInterval>;
  pending = false;
  open() {
    this.close();
    this.controller = new AbortController();
    void this.refresh();
    this.timer = setInterval(() => this.refresh(), 5000);
  }
  async refresh() {
    const controller = this.controller;
    if (!controller || this.pending) return;
    this.pending = true;
    try {
      const rooms = roomSchema
        .array()
        .parse(
          await fetchJson(
            "/api/rooms",
            AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]),
          ),
        );
      controller.signal.throwIfAborted();
      this.rooms = rooms;
      this.emit("rooms", rooms);
    } catch (e) {
      if (!controller.signal.aborted)
        this.emit("error", e instanceof Error ? e : new Error(String(e)));
    } finally {
      if (controller === this.controller) this.pending = false;
    }
  }
  join(id: string, name: string) {
    const room = this.rooms.find((r) => r.id === id);
    if (!room || !name.trim()) return;
    this.close();
    this.emit("join", { room, name: name.trim() });
  }
  close() {
    clearInterval(this.timer);
    this.controller?.abort();
    this.controller = null;
    this.pending = false;
    this.rooms = [];
  }
}
