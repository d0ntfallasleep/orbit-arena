// Сума роботи всіх кімнат у спільних вікнах по 1/30 с.
const windows = new Map<number, number>();
export function recordStep(start: number, end: number) {
  const width = 1000 / 30;
  const first = Math.floor(start / width);
  const last = Math.floor(end / width);
  for (let i = first; i <= last; i++) {
    const ms = Math.min(end, (i + 1) * width) - Math.max(start, i * width);
    windows.set(i, (windows.get(i) ?? 0) + ms);
  }
  if (windows.size > 2048) {
    const oldest = windows.keys().next().value;
    if (oldest !== undefined) windows.delete(oldest);
  }
}
export function stepWindows() {
  return [...windows];
}
