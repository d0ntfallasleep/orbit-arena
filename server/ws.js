import { WebSocket, WebSocketServer } from "ws";
import { numberOfTokens, parse } from "./protocol.js";
function send(socket, msg) {
  if (socket.readyState !== WebSocket.OPEN) return;
  if (socket.bufferedAmount > 65536) {
    socket.close(1013, "slow client");
    return;
  }
  socket.send(JSON.stringify({ v: 0, ...msg }));
}
function bind(room) {
  const broadcast = (msg) => {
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
export function sockets(http, manager) {
  const wss = new WebSocketServer({
    server: http,
    path: "/ws",
    maxPayload: 2048,
    perMessageDeflate: false,
  });
  wss.on("error", (e) => console.error("ws:", e.message));
  const timer = setInterval(() => {
    for (const s of wss.clients) {
      if (s.missed >= 2) {
        s.terminate();
        continue;
      }
      s.missed++;
      s.ping();
    }
  }, 15000);
  wss.on("connection", (s) => {
    let room;
    let id;
    s.missed = 0;
    s.on("pong", () => {
      s.missed = 0;
    });
    const bucket = { tokens: 20, time: performance.now() };
    const joinTimer = setTimeout(() => s.close(1008, "join timeout"), 5000);
    s.on("error", (e) => console.error("socket:", e.message));
    s.on("message", (raw, binary) => {
      if (s.readyState !== WebSocket.OPEN) return;
      if (!numberOfTokens(bucket, performance.now()))
        return s.close(1008, "rate limit");
      if (binary) return s.close(1003, "expected JSON text");
      let msg;
      try {
        msg = parse(raw.toString());
      } catch {
        return s.close(1007, "invalid message");
      }
      if (!room) {
        if (msg.type !== "join") return s.close(1008, "join first");
        const next = manager.rooms.get(msg.room);
        if (!next || next.players.size >= 8 || next.busy)
          return s.close(1008, "room unavailable");
        room = next;
        if (!room.listenerCount("join")) bind(room);
        clearTimeout(joinTimer);
        id = room.join(s, msg.name);
        return;
      }
      if (msg.type === "leave") return s.close(1000, "left");
      if (msg.type !== "chat") return s.close(1008, "already joined");
      if (room.busy) return s.close(1013, "log busy");
      room.chat(id, msg.text);
    });
    s.on("close", (code, reason) => {
      if (code !== 1000 && code !== 1001)
        console.warn("socket closed", code, reason.toString());
      clearTimeout(joinTimer);
      room?.leave(id);
    });
  });
  return async () => {
    clearInterval(timer);
    for (const s of wss.clients) s.close(1001, "server shutdown");
    const force = setTimeout(() => {
      for (const s of wss.clients) s.terminate();
    }, 1500);
    try {
      await new Promise((resolve) => wss.close(resolve));
    } finally {
      clearTimeout(force);
    }
  };
}
