// Викликати після вибору режиму. Повертає фактичну тривалість фону.
export function measureBackground() {
  return new Promise((resolve) => {
    let started: number | undefined;
    let timers = 0;
    let frames = 0;
    let timer: ReturnType<typeof setInterval>;
    let frame: number;
    function countFrame() {
      frames++;
      frame = requestAnimationFrame(countFrame);
    }
    function changed() {
      if (document.hidden) {
        started = performance.now();
        timer = setInterval(() => {
          timers++;
        }, 16);
        frame = requestAnimationFrame(countFrame);
      } else if (started !== undefined) {
        clearInterval(timer);
        cancelAnimationFrame(frame);
        document.removeEventListener("visibilitychange", changed);
        resolve({
          seconds: (performance.now() - started) / 1000,
          timers,
          frames,
        });
      }
    }
    document.addEventListener("visibilitychange", changed);
  });
}
