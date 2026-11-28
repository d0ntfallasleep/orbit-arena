import {
  type Input,
  type ServerMessage,
  serverSchema,
  unreachable,
} from "@orbit/shared/protocol.ts";
import { element } from "../dom.ts";
import * as timing from "./timing.ts";
export type Receive = (message: ServerMessage, size?: number) => void;
import { decode, encode } from "@orbit/shared/codec.ts";
const json = new URLSearchParams(location.search).get("codec") === "json";
const bytes = (data: string | ArrayBuffer) =>
  typeof data === "string"
    ? new TextEncoder().encode(data).length
    : data.byteLength;
function simulateNetwork(fn: () => void, drop = true) {
  const value = (name: string) =>
    Number(element(`#network [name=${name}]`, HTMLInputElement).value);
  if (drop && Math.random() * 100 < value("drop")) return;
  const ms = value("lag") + (Math.random() * 2 - 1) * value("jitter");
  setTimeout(fn, Math.max(0, ms));
}
export function connect(
  room: string,
  name: string,
  onMessage: Receive,
  onStatus: (s: string) => void,
) {
  let socket: WebSocket;
  let timer: ReturnType<typeof setTimeout>;
  let attempt = 0;
  let joined = false;
  let closed = false;
  const queue: string[] = [];
  function send(text: string) {
    const msg = JSON.stringify({ v: 0, type: "chat", text });
    if (joined && socket.readyState === WebSocket.OPEN) socket.send(msg);
    else if (!closed && queue.length < 20) queue.push(msg);
    else return false;
    return true;
  }
  function open() {
    onStatus("Підключення…");
    const scheme = location.protocol === "https:" ? "wss" : "ws";
    socket = new WebSocket(`${scheme}://${location.host}/ws`);
    const current = socket;
    socket.binaryType = "arraybuffer";
    socket.onopen = () =>
      socket.send(
        JSON.stringify({
          v: 0,
          type: "join",
          room,
          name,
          codec: json ? "json" : "binary",
        }),
      );
    socket.onmessage = ({ data }: MessageEvent<unknown>) => {
      let msg: ServerMessage;
      try {
        if (typeof data === "string")
          msg = serverSchema.parse(JSON.parse(data));
        else if (data instanceof ArrayBuffer) {
          timing.start("decode");
          const packet = decode(data);
          timing.end("decode");
          if (packet.type !== "snapshot") throw Error("snapshot");
          msg = packet;
        } else throw Error("frame");
      } catch {
        socket.close(1007, "invalid server message");
        return;
      }

      switch (msg.type) {
        case "shutdown":
          element("#leave", HTMLButtonElement).click();
          return;
        case "snapshot":
        case "pong":
          simulateNetwork(() => {
            if (!closed && socket === current && joined)
              onMessage(msg, bytes(data));
          }, msg.type === "snapshot");
          break;
        case "roster":
          if (!joined) {
            joined = true;
            attempt = 0;
            onStatus("Онлайн");
            for (const item of queue.splice(0)) socket.send(item);
          }
          onMessage(msg);
          break;
        case "chat":
        case "welcome":
          onMessage(msg);
          break;
        default:
          unreachable(msg);
      }
    };
    socket.onerror = () => onStatus("Помилка мережі");
    socket.onclose = (e) => {
      const joinedBeforeClose = joined;
      joined = false;
      if (closed) return;
      if (
        e.code === 1001 ||
        (e.code === 1006 && (joinedBeforeClose || attempt >= 2))
      ) {
        element("#leave", HTMLButtonElement).click();
        return;
      }
      if ([1000, 1007, 1008, 1009].includes(e.code)) {
        closed = true;
        onStatus(`З’єднання закрито: ${e.reason} · повернись у лобі`);
        return;
      }
      const delay = Math.min(8000, 500 * 2 ** attempt++);
      onStatus(`Повтор через ${delay} мс`);
      timer = setTimeout(open, delay);
    };
  }
  open();
  return {
    send,
    ready: () => joined && socket.readyState === WebSocket.OPEN,
    packet(m: Input) {
      const data = json ? JSON.stringify(m) : encode(m);
      const current = socket;
      simulateNetwork(() => {
        if (!closed && current === socket && current.readyState === 1)
          current.send(data);
      });
      return bytes(data);
    },
    ping(t: number) {
      const current = socket;
      simulateNetwork(() => {
        if (current === socket && current.readyState === 1)
          current.send(JSON.stringify({ type: "ping", v: 0, t }));
      }, false);
    },
    close() {
      closed = true;
      clearTimeout(timer);
      if (socket.readyState === WebSocket.OPEN)
        socket.send(JSON.stringify({ v: 0, type: "leave" }));
      socket.close();
    },
  };
}
