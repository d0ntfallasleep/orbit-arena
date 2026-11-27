import { element } from "../dom.ts";
import type { Receive } from "./connection.ts";
import { connect } from "./connection.ts";
const panel = element("#chat", HTMLElement);
const form = element("form", HTMLFormElement, panel);
let link: ReturnType<typeof connect>;
export function enterChat(room: string, name: string, receive: Receive) {
  const lines = element("ol", HTMLOListElement, panel);
  const status = element("output", HTMLOutputElement, panel);
  lines.replaceChildren();
  panel.hidden = false;
  element("#roster", HTMLElement, panel).textContent = "";
  element("a", HTMLAnchorElement, panel).hidden = true;
  link = connect(
    room,
    name,
    (msg, size) => {
      receive(msg, size);
      if (msg.type === "roster") {
        element("#roster", HTMLElement, panel).textContent =
          msg.names.join(", ");
        const a = element("a", HTMLAnchorElement, panel);
        a.href = `/api/replays/${msg.replay}`;
        a.hidden = false;
      }
      if (msg.type === "chat") {
        const li = document.createElement("li");
        li.textContent = `${msg.name} · ${msg.text}`;
        lines.append(li);
        if (lines.children.length > 100) lines.firstChild?.remove();
      }
    },
    (value) => {
      status.textContent = value;
    },
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    const field = element("[name=message]", HTMLInputElement, form);
    if (field.value.trim() && link.send(field.value.trim())) field.value = "";
  };
  return link;
}
export function leaveChat() {
  link?.close();
  panel.hidden = true;
}
