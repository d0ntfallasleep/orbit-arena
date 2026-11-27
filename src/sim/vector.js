export class Vector2 {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }
  add(v) {
    return new Vector2(this.x + v.x, this.y + v.y);
  }
  sub(v) {
    return new Vector2(this.x - v.x, this.y - v.y);
  }
  scale(k) {
    return new Vector2(this.x * k, this.y * k);
  }
  length() {
    return Math.hypot(this.x, this.y);
  }
  normalize() {
    const n = this.length();
    return n ? this.scale(1 / n) : new Vector2();
  }
  rotate(a) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return new Vector2(c * this.x - s * this.y, s * this.x + c * this.y);
  }
  dot(v) {
    return this.x * v.x + this.y * v.y;
  }
  static fromAngle(a) {
    return new Vector2(Math.cos(a), Math.sin(a));
  }
}
