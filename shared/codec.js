import { kinds, validInput } from "./protocol.js";
const header = 18;
const stride = 33;
export function encode(m) {
  if (m.type === "input") {
    if (!validInput(m)) throw Error("input");
    const v = new DataView(new ArrayBuffer(8));
    v.setUint8(0, 1);
    v.setUint8(1, 1);
    v.setUint32(2, m.seq, true);
    v.setInt8(6, m.turn);
    v.setUint8(7, Number(m.thrust) + 2 * Number(m.fire));
    return v.buffer;
  }
  const v = new DataView(new ArrayBuffer(header + m.entities.length * stride));
  v.setUint8(0, 1);
  v.setUint8(1, 2);
  v.setUint32(2, m.tick, true);
  v.setUint32(6, m.ack, true);
  v.setUint16(10, m.me, true);
  v.setUint32(12, m.score, true);
  v.setUint16(16, m.entities.length, true);
  for (const [i, e] of m.entities.entries()) {
    const p = header + i * stride;
    v.setUint32(p, e.id, true);
    v.setUint8(p + 4, kinds.indexOf(e.kind));
    v.setUint16(p + 5, e.slot, true);
    v.setUint32(p + 7, e.shot, true);
    for (const [j, k] of ["x", "y", "vx", "vy"].entries())
      v.setFloat32(p + 11 + 4 * j, e[k], true);
    v.setInt16(
      p + 27,
      Math.round(
        (Math.atan2(Math.sin(e.angle), Math.cos(e.angle)) * 32767) / Math.PI,
      ),
      true,
    );
    v.setUint8(p + 29, e.hp);
    v.setUint16(p + 30, Math.round(e.shield * 1000), true);
    v.setUint8(p + 32, Number(e.thrust) + 2 * Number(e.steer));
  }
  return v.buffer;
}
export function decode(buffer) {
  const v = ArrayBuffer.isView(buffer)
    ? new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
    : new DataView(buffer);
  if (v.byteLength < 2 || v.getUint8(0) !== 1) throw Error("version");
  if (v.getUint8(1) === 1) {
    if (v.byteLength !== 8 || v.getUint8(7) > 3)
      throw Error("input size/flags");
    const m = {
      v: 1,
      type: "input",
      seq: v.getUint32(2, true),
      turn: v.getInt8(6),
      thrust: !!(v.getUint8(7) & 1),
      fire: !!(v.getUint8(7) & 2),
    };
    if (!validInput(m)) throw Error("input");
    return m;
  }
  if (
    v.getUint8(1) !== 2 ||
    v.byteLength < header ||
    v.byteLength !== header + stride * v.getUint16(16, true)
  )
    throw Error("snapshot");
  const entities = [];
  for (let p = header; p < v.byteLength; p += stride) {
    const kind = kinds[v.getUint8(p + 4)];
    if (!kind) throw Error("kind");
    entities.push({
      id: v.getUint32(p, true),
      kind,
      slot: v.getUint16(p + 5, true),
      shot: v.getUint32(p + 7, true),
      x: v.getFloat32(p + 11, true),
      y: v.getFloat32(p + 15, true),
      vx: v.getFloat32(p + 19, true),
      vy: v.getFloat32(p + 23, true),
      angle: (v.getInt16(p + 27, true) * Math.PI) / 32767,
      hp: v.getUint8(p + 29),
      shield: v.getUint16(p + 30, true) / 1000,
      thrust: !!(v.getUint8(p + 32) & 1),
      steer: !!(v.getUint8(p + 32) & 2),
    });
  }
  return {
    type: "snapshot",
    v: 1,
    tick: v.getUint32(2, true),
    ack: v.getUint32(6, true),
    me: v.getUint16(10, true),
    score: v.getUint32(12, true),
    entities,
  };
}
