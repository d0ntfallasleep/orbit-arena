import { performance } from "node:perf_hooks";
import pino from "pino";
import { config } from "./config.ts";
import type { RoomManager } from "./rooms.ts";
export const settings = config();
export const log = pino({ level: settings.level });
let messages = 0;
let bytes = 0;
let last = performance.now();
let rate = 0;
let bandwidth = 0;
let elu = 0;
let previous = performance.eventLoopUtilization();
export const rejected: Record<string, number> = {};
export function reject(reason: string) {
  rejected[reason] = (rejected[reason] ?? 0) + 1;
}
export function traffic(size: number) {
  messages++;
  bytes += size;
}
setInterval(() => {
  const now = performance.now();
  rate = (messages * 1000) / (now - last);
  bandwidth = (bytes * 1000) / (now - last);
  last = now;
  messages = 0;
  bytes = 0;
  const current = performance.eventLoopUtilization();
  elu = performance.eventLoopUtilization(current, previous).utilization;
  previous = current;
}, 1000).unref();
export function metrics(manager: RoomManager) {
  const rooms = [...manager.rooms.values()];
  const ticks = rooms
    .flatMap((r) => r.match?.samples.filter(Number.isFinite) ?? [])
    .sort((a, b) => a - b);
  return {
    rooms: rooms.length,
    players: rooms.reduce((n, r) => n + r.players.size, 0),
    messagesPerSecond: rate,
    bytesPerSecond: bandwidth,
    tickP99Ms: ticks[Math.ceil(ticks.length * 0.99) - 1] ?? 0,
    elu,
    rss: process.memoryUsage().rss,
    rejected,
  };
}
