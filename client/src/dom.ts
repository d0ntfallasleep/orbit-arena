export function element<T extends HTMLElement>(
  selector: string,
  kind: { new (): T },
  root: ParentNode = document,
): T {
  const node = root.querySelector(selector);
  if (!(node instanceof kind)) throw Error(`Відсутній елемент ${selector}`);
  return node;
}
export function context2d(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas 2D недоступний");
  return ctx;
}
export function errorText(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
