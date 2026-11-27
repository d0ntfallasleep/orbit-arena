import { unreachable } from "@orbit/shared/protocol.ts";
import type { EntityState } from "@orbit/shared/protocol.ts";
import { context2d } from "../dom.ts";
type Point = { x: number; y: number };
export type RenderEntity = {
  kind: EntityState["kind"];
  pos: Point;
  previous: Point;
  angle: number;
  previousAngle: number;
  radius: number;
  particles: { pos: Point }[];
  thrust?: boolean;
  shield?: number;
  steer?: boolean;
  player?: boolean;
};
import { between, height, width } from "@orbit/shared/sim/arena.ts";
export function createRenderer(canvas: HTMLCanvasElement, sheet: ImageBitmap) {
  const ctx = context2d(canvas);
  function resize() {
    canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  return (world: RenderEntity[], alpha: number) => {
    ctx.fillStyle = "#101b29";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#78909f";
    for (let i = 0; i < 95; i++)
      ctx.fillRect((i * 719) % width, (i * i * 13 + i * 53) % height, 1.8, 1.8);
    for (const ship of world) {
      ctx.save();
      ctx.translate(
        between(ship.previous.x, ship.pos.x, alpha, width),
        between(ship.previous.y, ship.pos.y, alpha, height),
      );
      ctx.rotate(between(ship.previousAngle, ship.angle, alpha, Math.PI * 2));
      switch (ship.kind) {
        case "explosion": {
          ctx.fillStyle = "#ffaf64";
          for (const p of ship.particles) ctx.fillRect(p.pos.x, p.pos.y, 3, 3);
          break;
        }
        case "pickup": {
          ctx.strokeStyle = "#78ff95";
          ctx.lineWidth = 3;
          ctx.strokeRect(-9, -9, 18, 18);
          ctx.fillStyle = "#78ff95";
          ctx.fillRect(-5, -1, 10, 2);
          ctx.fillRect(-1, -5, 2, 10);
          break;
        }
        case "bullet":
        case "asteroid": {
          const tile = ship.kind === "bullet" ? 2 : ship.steer ? 4 : 3;
          const r = ship.radius;
          ctx.drawImage(sheet, tile * 32, 0, 32, 32, -r, -r, 2 * r, 2 * r);
          break;
        }
        case "ship": {
          if ((ship.shield ?? 0) > 0) {
            ctx.strokeStyle = "#78ff95";
            ctx.beginPath();
            ctx.arc(0, 0, 19, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (ship.thrust) {
            ctx.fillStyle = "#ffac65";
            ctx.beginPath();
            ctx.moveTo(-8, -4);
            ctx.lineTo(-24, 0);
            ctx.lineTo(-8, 4);
            ctx.fill();
          }
          ctx.drawImage(
            sheet,
            ship.player ? 0 : 32,
            0,
            32,
            32,
            -16,
            -16,
            32,
            32,
          );
          break;
        }
        default:
          unreachable(ship.kind);
      }
      ctx.restore();
    }
  };
}
