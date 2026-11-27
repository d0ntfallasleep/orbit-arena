import { decode, encode } from "@orbit/shared/codec.js";
const json = new URLSearchParams(location.search).get("codec") === "json";
const bytes = (data) =>
  typeof data === "string"
    ? new TextEncoder().encode(data).length
    : data.byteLength;
function simulateNetwork(fn, drop = true) {
  const value = (name) =>
    Number(document.querySelector(`#network [name=${name}]`).value);
  if (drop && Math.random() * 100 < value("drop")) return;
  const ms = value("lag") + (Math.random() * 2 - 1) * value("jitter");
  setTimeout(fn, Math.max(0, ms));
}
export function connect(room, name, onMessage, onStatus) {
  let socket;
  let timer;
  let attempt = 0;
  let joined = false;
  let closed = false;
  const queue = [];
  function send(text) {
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
    socket.onmessage = ({ data }) => {
      const msg = typeof data === "string" ? JSON.parse(data) : decode(data);
      if (msg.type === "snapshot" || msg.type === "pong") {
        simulateNetwork(() => {
          if (!closed && socket === current && joined)
            onMessage(msg, bytes(data));
        }, msg.type === "snapshot");
        return;
      }
      if (msg.type === "roster" && !joined) {
        joined = true;
        attempt = 0;
        onStatus("Онлайн");
        for (const item of queue.splice(0)) socket.send(item);
      }
      onMessage(msg);
    };
    socket.onerror = () => onStatus("Помилка мережі");
    socket.onclose = (e) => {
      joined = false;
      if (closed) return;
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
    packet(m) {
      const data = json ? JSON.stringify(m) : encode(m);
      const current = socket;
      simulateNetwork(() => {
        if (!closed && current === socket && current.readyState === 1)
          current.send(data);
      });
      return bytes(data);
    },
    ping(t) {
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
