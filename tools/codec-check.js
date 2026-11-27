import { decode, encode } from "@orbit/shared/codec.ts";
import { fixture, hash } from "@orbit/shared/fixture.ts";
const frames = fixture();
for (const format of ["JSON", "DataView"]) {
  const pack = format === "JSON" ? JSON.stringify : encode;
  const unpack = format === "JSON" ? JSON.parse : decode;
  const size = (m) => {
    const b = pack(m);
    return typeof b === "string" ? Buffer.byteLength(b) : b.byteLength;
  };
  const avg = frames.reduce((a, s) => a + size(s), 0) / frames.length;
  const up =
    frames.reduce(
      (a, s) =>
        a +
        size({
          v: 1,
          type: "input",
          seq: s.tick,
          turn: 1,
          thrust: true,
          fire: false,
        }),
      0,
    ) / frames.length;
  for (const frame of frames) unpack(pack(frame));
  const start = performance.now();
  for (let i = 0; i < 20; i++) for (const frame of frames) unpack(pack(frame));
  console.log(
    format,
    avg.toFixed(1),
    ((avg * 30) / 1000).toFixed(2),
    ((up * 30) / 1000).toFixed(2),
    (((performance.now() - start) * 1000) / (frames.length * 20)).toFixed(2),
  );
}
console.log("Node hash:", hash());
