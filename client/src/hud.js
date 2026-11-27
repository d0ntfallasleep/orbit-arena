export function bindHud(bus) {
  let points = 0;
  bus.addEventListener("score", (e) => {
    points = e.detail;
  });
  const hud = document.querySelector("#hud");
  const score = document.querySelector("#score");
  return (world, stats) => {
    const player = [...world.ofKind("ship")].find((s) => s.player);
    score.textContent = player
      ? `Очки: ${points} · HP: ${player.hp}/3 · Щит: ${player.shield.toFixed(1)} с`
      : `Очки: ${points} · Відродження…`;
    hud.textContent = `${stats.sps.toFixed(0)} steps/s · ${stats.fps.toFixed(0)} frames/s · ${stats.ms.toFixed(1)} ms`;
  };
}
