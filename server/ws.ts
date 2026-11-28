import type { Server } from "node:http";
import { decode } from "@orbit/shared/codec.ts";
import {
  type ServerMessage,
  parseClientMessage,
  unreachable,
} from "@orbit/shared/protocol.ts";
import { WebSocket, WebSocketServer } from "ws";
import { Match } from "./match.ts";
import { log, reject, settings, traffic } from "./ops.ts";
import { numberOfTokens } from "./protocol.ts";
import type { Room, RoomManager } from "./rooms.ts";
type Control = Exclude<ServerMessage, { type: "snapshot" }>;
type Body<T> = T extends Control ? Omit<T, "v"> : never;
function send(socket: WebSocket, msg: Body<Control>) {
  if (socket.readyState !== WebSocket.OPEN) return;
  if (socket.bufferedAmount > 65536) {
    socket.close(1013, "slow client");
    return;
  }
  const frame = JSON.stringify({ v: 0, ...msg });
  traffic(Buffer.byteLength(frame));
  socket.send(frame);
}
function bind(room: Room) {
  const broadcast = (msg: Body<Control>) => {
    for (const { socket } of room.players.values()) send(socket, msg);
  };
  const roster = () =>
    broadcast({
      type: "roster",
      names: [...room.players.values()].map((p) => p.name),
      replay: room.replayId,
    });
  room.on("join", roster);
  room.on("leave", roster);
  room.on("chat", broadcast);
}
export function heartbeat<T extends Pick<WebSocket, "ping" | "terminate">>(
  clients: Iterable<T>,
) {
  const misses = new WeakMap<T, number>();
  const timer = setInterval(() => {
    for (const s of clients) {
      if ((misses.get(s) ?? 0) >= 2) {
        s.terminate();
        continue;
      }
      misses.set(s, (misses.get(s) ?? 0) + 1);
      s.ping();
    }
  }, 15000);
  return { misses, timer };
}
export function sockets(http: Server, manager: RoomManager) {
  const ips = new Map<string, number>();
  const wss = new WebSocketServer({
    server: http,
    verifyClient: ({
      req,
      origin,
    }: { req: import("node:http").IncomingMessage; origin: string }) => {
      if (!settings.origins.includes(origin)) {
        reject("origin");
        return false;
      }
      const ip = req.socket.remoteAddress ?? "unknown";
      if ((ips.get(ip) ?? 0) >= settings.perIp) {
        reject("ip");
        return false;
      }
      return true;
    },
    path: "/ws",
    maxPayload: 2048,
    perMessageDeflate: false,
  });
  wss.on("error", (e) => log.error({ err: e }, "ws"));
  const { misses, timer } = heartbeat(wss.clients);
  wss.on("connection", (s, req) => {
    const ip = req.socket.remoteAddress ?? "unknown";
    ips.set(ip, (ips.get(ip) ?? 0) + 1);
    let room: Room | undefined;
    let id: string | undefined;
    const movement = { tokens: 60, time: performance.now() };
    misses.set(s, 0);
    s.on("pong", () => {
      misses.set(s, 0);
    });
    const bucket = { tokens: 20, time: performance.now() };
    const joinTimer = setTimeout(() => s.close(1008, "join timeout"), 5000);
    s.on("error", (e) => log.warn({ code: e.name }, "socket error"));
    s.on("message", (raw, binary) => {
      if (s.readyState !== WebSocket.OPEN) return;
      traffic(
        Buffer.isBuffer(raw) ? raw.length : Buffer.byteLength(raw.toString()),
      );
      let wire: unknown;
      try {
        if (binary) {
          if (!Buffer.isBuffer(raw) || raw.length !== 8) throw Error();
          wire = decode(raw);
        } else wire = raw.toString();
      } catch {
        reject("binary");
        log.warn("invalid binary");
        return s.close(1007, "invalid packet");
      }
      const parsed = parseClientMessage(wire);
      if (!parsed.ok) {
        reject("packet");
        log.warn({ roomId: room?.id, playerId: id }, "invalid packet");
        return s.close(1007, parsed.error);
      }
      const data = parsed.value;
      if (data.type !== "input" && !numberOfTokens(bucket, performance.now()))
        return s.close(1008, "rate limit");
      switch (data.type) {
        case "input": {
          if (!room?.match) return s.close(1008, "join first");
          const now = performance.now();
          movement.tokens = Math.min(
            60,
            movement.tokens + (now - movement.time) * 0.04,
          );
          movement.time = now;
          if (movement.tokens < 1) return s.close(1008, "input rate");
          movement.tokens--;
          room.match.input(s, data);
          return;
        }
        case "ping":
          if (!room) return s.close(1008, "join first");
          send(s, { type: "pong", t: data.t });
          return;
        case "join": {
          if (room) return s.close(1008, "already joined");
          const next = manager.rooms.get(data.room);
          if (!next || next.players.size >= settings.players || next.busy)
            return s.close(1008, "room unavailable");
          room = next;
          if (!room.listenerCount("join")) bind(room);
          clearTimeout(joinTimer);
          id = room.join(s, data.name);
          log.info({ roomId: room.id, playerId: id }, "join");
          room.match ??= new Match(room.arena);
          if (data.codec) room.match.add(s, data.codec === "json");
          return;
        }
        case "leave":
          return s.close(1000, "left");
        case "chat":
          if (!room || !id) return s.close(1008, "join first");
          if (room.busy) return s.close(1013, "log busy");
          room.chat(id, data.text);
          return;
        default:
          return unreachable(data);
      }
    });
    s.on("close", (code) => {
      if (code !== 1000 && code !== 1001) log.warn({ code }, "socket closed");
      const count = (ips.get(ip) ?? 1) - 1;
      if (count) ips.set(ip, count);
      else ips.delete(ip);
      log.info({ roomId: room?.id, playerId: id, code }, "disconnect");
      clearTimeout(joinTimer);
      room?.match?.remove(s);
      if (id) room?.leave(id);
    });
  });
  return async () => {
    clearInterval(timer);
    for (const s of wss.clients) {
      if (s.readyState === WebSocket.OPEN)
        s.send(JSON.stringify({ v: 0, type: "shutdown" }));
      s.close(1001, "server shutdown");
    }
    const force = setTimeout(() => {
      for (const s of wss.clients) s.terminate();
    }, 1500);
    try {
      await new Promise<void>((resolve) => wss.close(() => resolve()));
    } finally {
      clearTimeout(force);
    }
  };
}
