export function createInput(target: Window) {
  const down = new Set<string>();
  const pressed = new Set<string>();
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
    if (
      !keys.includes(event.code) ||
      ["SELECT", "INPUT", "BUTTON"].includes(
        event.target instanceof Element ? event.target.tagName : "",
      )
    )
      return;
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
    isDown: (code: string) => down.has(code),
    justPressed: (code: string) => pressed.delete(code),
  };
}
export function mobileControls() {
  const bar = document.createElement("div");
  bar.id = "touch-controls";
  for (const [code, label] of [
    ["ArrowLeft", "↶"],
    ["ArrowUp", "Тяга"],
    ["ArrowRight", "↷"],
    ["Space", "Вогонь"],
  ] as const) {
    const button = document.createElement("button");
    button.textContent = label;
    button.onpointerdown = (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      window.dispatchEvent(new KeyboardEvent("keydown", { code }));
    };
    button.onlostpointercapture = () =>
      window.dispatchEvent(new KeyboardEvent("keyup", { code }));
    bar.append(button);
  }
  document.querySelector("footer")?.append(bar);
}
