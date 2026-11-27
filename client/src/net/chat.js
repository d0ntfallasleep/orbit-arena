import { connect } from "./connection.js";
const panel = document.querySelector("#chat");
const form = panel.querySelector("form");
let link;
export function enterChat(room, name, receive) {
  const lines = panel.querySelector("ol");
  const status = panel.querySelector("output");
  lines.replaceChildren();
  panel.hidden = false;
  panel.querySelector("#roster").textContent = "";
  panel.querySelector("a").hidden = true;
  link = connect(
    room,
    name,
    (msg, size) => {
      receive(msg, size);
      if (msg.type === "roster") {
        panel.querySelector("#roster").textContent = msg.names.join(", ");
        const a = panel.querySelector("a");
        a.href = `/api/replays/${msg.replay}`;
        a.hidden = false;
      }
      if (msg.type === "chat") {
        const li = document.createElement("li");
        li.textContent = `${msg.name} · ${msg.text}`;
        lines.append(li);
        if (lines.children.length > 100) lines.firstChild.remove();
      }
    },
    (value) => {
      status.textContent = value;
    },
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    const field = form.elements.message;
    if (field.value.trim() && link.send(field.value.trim())) field.value = "";
  };
  return link;
}
export function leaveChat() {
  link?.close();
  panel.hidden = true;
}
