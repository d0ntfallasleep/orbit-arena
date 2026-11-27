export class Vector2 {
  readonly x: number;
  readonly y: number;
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }
  add(v: Vector2) {
    return new Vector2(this.x + v.x, this.y + v.y);
  }
  sub(v: Vector2) {
    return new Vector2(this.x - v.x, this.y - v.y);
  }
  scale(k: number) {
    return new Vector2(this.x * k, this.y * k);
  }
  length() {
    return Math.hypot(this.x, this.y);
  }
  normalize() {
    const n = this.length();
    return n ? this.scale(1 / n) : new Vector2();
  }
  rotate(a: number) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return new Vector2(c * this.x - s * this.y, s * this.x + c * this.y);
  }
  dot(v: Vector2) {
    return this.x * v.x + this.y * v.y;
  }
  static fromAngle(a: number) {
    return new Vector2(Math.cos(a), Math.sin(a));
  }
}
