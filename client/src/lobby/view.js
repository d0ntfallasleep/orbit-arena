export function bindLobby(lobby) {
  const form = document.querySelector("#lobby");
  const select = form.elements.room;
  const status = form.querySelector("output");
  lobby.addEventListener("rooms", ({ detail }) => {
    const previous = select.value;
    select.replaceChildren(...detail.map((r) => new Option(r.name, r.id)));
    if (detail.some((r) => r.id === previous)) select.value = previous;
    form.elements.join.disabled = !detail.length;
    status.textContent = detail.length ? "" : "Немає кімнат";
  });
  lobby.addEventListener("error", ({ detail }) => {
    status.textContent = `Кімнати: ${detail.message}. Можна оновити список.`;
  });
  form.elements.create.onclick = async () => {
    const field = form.elements.newRoom;
    if (!field.value.trim()) {
      field.focus();
      return;
    }
    const signal = lobby.controller?.signal;
    if (!signal) return;
    form.elements.create.disabled = true;
    try {
      const r = await fetch("/api/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
        body: JSON.stringify({
          name: field.value.trim(),
          arena: form.elements.arena.value,
        }),
      });
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const room = await r.json();
      await lobby.refresh();
      if (!signal.aborted) {
        select.value = room.id;
        field.value = "";
      }
    } catch (e) {
      if (!signal.aborted) status.textContent = e.message;
    } finally {
      form.elements.create.disabled = false;
    }
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    lobby.join(select.value, form.elements.pilot.value);
  };
  form.elements.refresh.onclick = () => lobby.refresh();
  return () => {
    form.hidden = false;
    select.replaceChildren();
    form.elements.join.disabled = true;
    status.textContent = "Пошук кімнат…";
    lobby.open();
  };
}
