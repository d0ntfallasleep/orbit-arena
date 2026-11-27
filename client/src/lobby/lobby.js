import { fetchJson } from "../assets/loader.js";
export class Lobby extends EventTarget {
  rooms = [];
  open() {
    this.close();
    this.controller = new AbortController();
    this.refresh();
    this.timer = setInterval(() => this.refresh(), 5000);
  }
  async refresh() {
    const controller = this.controller;
    if (!controller || this.pending) return;
    this.pending = true;
    try {
      const rooms = await fetchJson(
        "/api/rooms",
        AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]),
      );
      controller.signal.throwIfAborted();
      this.rooms = rooms;
      this.dispatchEvent(new CustomEvent("rooms", { detail: rooms }));
    } catch (e) {
      if (!controller.signal.aborted)
        this.dispatchEvent(new CustomEvent("error", { detail: e }));
    } finally {
      if (controller === this.controller) this.pending = false;
    }
  }
  join(id, name) {
    const room = this.rooms.find((r) => r.id === id);
    if (!room || !name.trim()) return;
    this.close();
    this.dispatchEvent(
      new CustomEvent("join", { detail: { room, name: name.trim() } }),
    );
  }
  close() {
    clearInterval(this.timer);
    this.controller?.abort();
    this.controller = null;
    this.pending = false;
    this.rooms = [];
  }
}
