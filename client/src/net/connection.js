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
    socket.onopen = () =>
      socket.send(JSON.stringify({ v: 0, type: "join", room, name }));
    socket.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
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
    close() {
      closed = true;
      clearTimeout(timer);
      if (socket.readyState === WebSocket.OPEN)
        socket.send(JSON.stringify({ v: 0, type: "leave" }));
      socket.close();
    },
  };
}
