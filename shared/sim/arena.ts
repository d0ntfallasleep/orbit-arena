export const width = 960;
export const height = 540;
export function wrap(value: number, size: number) {
  return ((value % size) + size) % size;
}
// Найкоротший шлях між двома точками на кільці.
export function between(a: number, b: number, alpha: number, size: number) {
  return wrap(a + (wrap(b - a + size / 2, size) - size / 2) * alpha, size);
}
