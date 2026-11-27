export const width = 960;
export const height = 540;
export function wrap(value, size) {
  return ((value % size) + size) % size;
}
// Найкоротший шлях між двома точками на кільці.
export function between(a, b, alpha, size) {
  return wrap(a + (wrap(b - a + size / 2, size) - size / 2) * alpha, size);
}
