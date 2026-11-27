export const dt = 1 / 30;
export const kinds = ["ship", "bullet", "asteroid", "pickup", "explosion"];
export function validInput(m) {
  return (
    m?.type === "input" &&
    m.v === 1 &&
    Number.isInteger(m.seq) &&
    m.seq > 0 &&
    m.seq <= 0xffffffff &&
    [-1, 0, 1].includes(m.turn) &&
    typeof m.thrust === "boolean" &&
    typeof m.fire === "boolean" &&
    Object.keys(m).length === 6
  );
}
export function stateOf(e) {
  return {
    id: e.id,
    kind: e.kind,
    slot: e.slot ?? e.pilot ?? 0,
    shot: e.shot ?? 0,
    x: e.pos.x,
    y: e.pos.y,
    vx: e.vel.x,
    vy: e.vel.y,
    angle: e.angle,
    hp: e.hp ?? 0,
    shield: e.shield ?? 0,
    thrust: !!e.thrust,
    steer: !!e.steer,
  };
}
