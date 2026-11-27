export function createLoop({
  step = 1 / 60,
  simulate,
  render,
  mode = "normal",
}: {
  step?: number;
  mode?: string;
  simulate: (dt: number) => void;
  render: (
    alpha: number,
    stats: { fps: number; sps: number; ms: number },
  ) => void;
}) {
  let active = false;
  let handle = 0;
  let last = 0;
  let elapsed = 0;
  let accumulator = 0;
  let frames = 0;
  let steps = 0;
  let total = 0;
  const stats = { fps: 0, sps: 0, ms: 0 };
  function frame(now: number) {
    if (!active) return;
    const delta = Math.max(0, (now - last) / 1000);
    last = now;
    stats.ms = delta * 1000;
    const dt = Math.min(delta, 0.25);
    if (mode === "variable") {
      simulate(dt);
      steps++;
    } else {
      accumulator += dt;
      while (accumulator + 1e-12 >= step) {
        simulate(step);
        accumulator = Math.max(0, accumulator - step);
        steps++;
      }
    }
    frames++;
    total++;
    elapsed += delta;
    if (elapsed >= 1) {
      stats.fps = frames / elapsed;
      stats.sps = steps / elapsed;
      frames = 0;
      steps = 0;
      elapsed = 0;
    }
    render(mode === "variable" ? 1 : accumulator / step, stats);
    if (mode === "block" && total % 60 === 0) {
      const end = performance.now() + 100;
      while (performance.now() < end) {
        /* Навмисна затримка експерименту. */
      }
    }
    if (active && mode !== "interval") handle = requestAnimationFrame(frame);
  }
  return {
    start() {
      if (active) return;
      active = true;
      elapsed = 0;
      accumulator = 0;
      frames = 0;
      steps = 0;
      total = 0;
      last = performance.now();
      if (mode === "interval")
        handle = window.setInterval(() => frame(performance.now()), 16);
      else handle = requestAnimationFrame(frame);
    },
    stop() {
      active = false;
      if (mode === "interval") clearInterval(handle);
      else cancelAnimationFrame(handle);
    },
  };
}
