import type { World } from "@orbit/shared/sim/world.ts";
import { element } from "./dom.ts";
export function bindHud(bus: EventTarget) {
  let points = 0;
  bus.addEventListener("score", (e) => {
    if (e instanceof CustomEvent && typeof e.detail === "number")
      points = e.detail;
  });
  const hud = element("#hud", HTMLElement);
  const score = element("#score", HTMLElement);
  return (world: World, stats: { sps: number; fps: number; ms: number }) => {
    const player = [...world.ofKind("ship")].find((s) => s.player);
    score.textContent = player
      ? `Очки: ${points} · HP: ${player.hp}/3 · Щит: ${player.shield.toFixed(1)} с`
      : `Очки: ${points} · Відродження…`;
    hud.textContent = `${stats.sps.toFixed(0)} steps/s · ${stats.fps.toFixed(0)} frames/s · ${stats.ms.toFixed(1)} ms`;
  };
}
