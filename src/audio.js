let ctx;
export async function unlockAudio() {
  ctx ??= new AudioContext();
  await ctx.resume();
  return ctx;
}
export function bindAudio(bus, assets) {
  for (const name of ["fired", "hit", "exploded"]) {
    bus.addEventListener(name, () => {
      const source = ctx.createBufferSource();
      source.buffer = assets[name];
      source.connect(ctx.destination);
      source.start();
    });
  }
}
