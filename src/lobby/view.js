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
