import { expect, test, vi } from "vitest";
import { heartbeat } from "../ws.ts";
test("два пропущені pong дають розрив, відповідь скидає лічильник", () => {
  vi.useFakeTimers();
  try {
    const silent = { ping: vi.fn(), terminate: vi.fn() };
    const live = { ping: vi.fn(), terminate: vi.fn() };
    const { misses, timer } = heartbeat([silent, live]);
    vi.advanceTimersByTime(30000);
    expect(silent.ping).toHaveBeenCalledTimes(2);
    misses.set(live, 0);
    vi.advanceTimersByTime(15000);
    expect(silent.terminate).toHaveBeenCalledOnce();
    expect(live.terminate).not.toHaveBeenCalled();
    clearInterval(timer);
  } finally {
    vi.useRealTimers();
  }
});
