import type { Assets } from "./assets/loader.ts";
import type { Bus, GameEvents } from "./bus.ts";
let ctx: AudioContext;
export async function unlockAudio() {
  ctx ??= new AudioContext();
  await ctx.resume();
  return ctx;
}
export function bindAudio(bus: Bus<GameEvents>, assets: Assets) {
  const names: (keyof GameEvents)[] = ["fired", "hit", "exploded"];
  for (const name of names) {
    bus.on(name, () => {
      const source = ctx.createBufferSource();
      source.buffer = assets[name];
      source.connect(ctx.destination);
      source.start();
    });
  }
}
