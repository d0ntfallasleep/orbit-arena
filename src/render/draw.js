import { between, height, width } from "../sim/arena.js";
export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  function resize() {
    canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  return (prev, ship, alpha) => {
    ctx.fillStyle = "#101b29";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#78909f";
    for (let i = 0; i < 95; i++)
      ctx.fillRect((i * 719) % width, (i * i * 13 + i * 53) % height, 1.8, 1.8);
    ctx.save();
    ctx.translate(
      between(prev.x, ship.x, alpha, width),
      between(prev.y, ship.y, alpha, height),
    );
    ctx.rotate(between(prev.angle, ship.angle, alpha, Math.PI * 2));
    if (ship.thrust) {
      ctx.fillStyle = "#ffac65";
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.lineTo(-24, 0);
      ctx.lineTo(-8, 4);
      ctx.fill();
    }
    ctx.fillStyle = "#bcf5ec";
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-11, -10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
}
