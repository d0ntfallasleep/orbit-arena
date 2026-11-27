export function createInput(target) {
  const down = new Set();
  const pressed = new Set();
  const keys = [
    "KeyW",
    "KeyA",
    "KeyD",
    "ArrowUp",
    "ArrowLeft",
    "ArrowRight",
    "KeyR",
    "Space",
  ];
  target.addEventListener("keydown", (event) => {
    if (!keys.includes(event.code) || event.target.tagName === "SELECT") return;
    event.preventDefault();
    if (!down.has(event.code)) pressed.add(event.code);
    down.add(event.code);
  });
  target.addEventListener("keyup", (event) => down.delete(event.code));
  target.addEventListener("blur", () => {
    down.clear();
    pressed.clear();
  });
  return {
    isDown: (code) => down.has(code),
    justPressed: (code) => pressed.delete(code),
  };
}
