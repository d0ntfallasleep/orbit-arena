import { roomSchema } from "@orbit/shared/protocol.ts";
import { element, errorText } from "../dom.ts";
import type { Lobby } from "./lobby.ts";
export function bindLobby(lobby: Lobby) {
  const form = element("#lobby", HTMLFormElement);
  const select = element("[name=room]", HTMLSelectElement, form);
  const status = element("output", HTMLOutputElement, form);
  lobby.on("rooms", (detail) => {
    const previous = select.value;
    select.replaceChildren(...detail.map((r) => new Option(r.name, r.id)));
    if (detail.some((r) => r.id === previous)) select.value = previous;
    element("[name=join]", HTMLButtonElement, form).disabled = !detail.length;
    status.textContent = detail.length ? "" : "Немає кімнат";
  });
  lobby.on("error", (detail) => {
    status.textContent = `Кімнати: ${detail.message}. Можна оновити список.`;
  });
  element("[name=create]", HTMLButtonElement, form).onclick = async () => {
    const field = element("[name=newRoom]", HTMLInputElement, form);
    if (!field.value.trim()) {
      field.focus();
      return;
    }
    const signal = lobby.controller?.signal;
    if (!signal) return;
    element("[name=create]", HTMLButtonElement, form).disabled = true;
    try {
      const r = await fetch("/api/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
        body: JSON.stringify({
          name: field.value.trim(),
          arena: element("[name=arena]", HTMLSelectElement, form).value,
        }),
      });
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const room = roomSchema.parse(await r.json());
      await lobby.refresh();
      if (!signal.aborted) {
        select.value = room.id;
        field.value = "";
      }
    } catch (e) {
      if (!signal.aborted) status.textContent = errorText(e);
    } finally {
      element("[name=create]", HTMLButtonElement, form).disabled = false;
    }
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    lobby.join(
      select.value,
      element("[name=pilot]", HTMLInputElement, form).value,
    );
  };
  element("[name=refresh]", HTMLButtonElement, form).onclick = () =>
    lobby.refresh();
  return () => {
    form.hidden = false;
    select.replaceChildren();
    element("[name=join]", HTMLButtonElement, form).disabled = true;
    status.textContent = "Пошук кімнат…";
    lobby.open();
  };
}
