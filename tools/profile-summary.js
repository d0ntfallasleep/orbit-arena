// node tools/profile-summary.js profiles
import { readFile, readdir } from "node:fs/promises";
const dir = process.argv[2] ?? "profiles";
const read = async (file) =>
  JSON.parse(await readFile(`${dir}/${file}`, "utf8"));
const q = (values, p) =>
  values.toSorted((a, b) => a - b)[Math.ceil(values.length * p) - 1];
function cpuTop(p, server = false) {
  const nodes = new Map(p.nodes.map((n) => [n.id, n.callFrame]));
  const sums = new Map();
  for (const [i, id] of p.samples.entries()) {
    const f = nodes.get(id);
    if (
      !f?.url ||
      (server ? !/\/(shared|server)\//.test(f.url) : !/^http:/.test(f.url))
    )
      continue;
    const key = `${f.functionName || "(anonymous)"} @ ${f.url.split("/").pop().split("?")[0]}:${f.lineNumber + 1}`;
    sums.set(key, (sums.get(key) ?? 0) + p.timeDeltas[i] / 1000);
  }
  return [...sums].sort((a, b) => b[1] - a[1]).slice(0, 3);
}
const frames = await read("frames.json");
const { traceEvents } = await read("trace.json");
const main = traceEvents.find(
  (e) => e.name === "thread_name" && e.args.name === "CrRendererMain",
);
const pauses = traceEvents.filter(
  (e) =>
    e.tid === main.tid &&
    e.pid === main.pid &&
    e.ph === "X" &&
    ["MinorGC", "MajorGC"].includes(e.name),
);
const heap = await read("heap.json");
const alloc = new Map();
function visit(node) {
  const f = node.callFrame;
  const key = `${f.functionName || "(anonymous)"} @ ${f.url.split("/").pop()?.split("?")[0] || "V8"}:${f.lineNumber + 1}`;
  alloc.set(key, (alloc.get(key) ?? 0) + node.selfSize);
  for (const c of node.children) visit(c);
}
visit(heap.head);
const server = (await readdir(dir)).find(
  (n) => n.startsWith("CPU.") && n.endsWith(".cpuprofile"),
);
const stats = await read("stats.json");
console.log(
  JSON.stringify(
    {
      frames: frames.length,
      interval: [0.5, 0.95, 0.99].map((p) => q(frames, p)),
      minor: pauses.filter((p) => p.name === "MinorGC").length,
      major: pauses.filter((p) => p.name === "MajorGC").length,
      gcTotal: pauses.reduce((s, p) => s + p.dur / 1000, 0),
      gcMax: Math.max(0, ...pauses.map((p) => p.dur / 1000)),
      alloc: [...alloc].sort((a, b) => b[1] - a[1]).slice(0, 3),
      cpu: cpuTop(await read("browser.cpuprofile")),
      server: server ? cpuTop(await read(server), true) : [],
      tick99: q(stats.rooms[0].samples, 0.99),
    },
    null,
    2,
  ),
);
