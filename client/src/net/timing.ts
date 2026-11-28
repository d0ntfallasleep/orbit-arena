// Вимірювання можна увімкнути через ?profile, без нескінченного накопичення записів.
const active = new URLSearchParams(location.search).has("profile");
export function start(name: string) {
  if (active) performance.mark(name);
}
export function end(name: string) {
  if (!active) return;
  performance.measure(name, name);
  performance.clearMarks(name);
  performance.clearMeasures(name);
}
