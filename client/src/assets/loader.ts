import { z } from "zod";
const coord = z.tuple([z.number(), z.number()]);
const arena = z.object({ enemy: coord, rock: coord });
const arenaSchema = z.object({ orbit: arena, belt: arena });
const manifestSchema = z.array(
  z.discriminatedUnion("type", [
    z.object({
      type: z.literal("image"),
      id: z.literal("sheet"),
      url: z.string(),
    }),
    z.object({
      type: z.literal("json"),
      id: z.literal("arenas"),
      url: z.string(),
    }),
    z.object({
      type: z.literal("audio"),
      id: z.enum(["fired", "hit", "exploded"]),
      url: z.string(),
    }),
  ]),
);
export type Assets = {
  sheet: ImageBitmap;
  arenas: z.infer<typeof arenaSchema>;
  fired: AudioBuffer;
  hit: AudioBuffer;
  exploded: AudioBuffer;
};
async function response(url: string, signal?: AbortSignal) {
  const r = await fetch(url, { signal });
  if (!r.ok) {
    const e = new Error(`HTTP ${r.status}: ${url}`);
    Object.assign(e, { status: r.status });
    throw e;
  }
  return r;
}
export async function fetchJson(
  url: string,
  signal?: AbortSignal,
): Promise<unknown> {
  const r = await response(url, signal);
  try {
    return await r.json();
  } catch (e) {
    if (e instanceof SyntaxError)
      throw new SyntaxError(`Некоректний JSON: ${url}`);
    throw e;
  }
}
export const loadJson = fetchJson;
export async function loadImage(url: string, signal?: AbortSignal) {
  const r = await response(url, signal);
  const image = await createImageBitmap(await r.blob());
  if (signal?.aborted) {
    image.close();
    signal.throwIfAborted();
  }
  return image;
}
export async function loadAudio(
  ctx: BaseAudioContext,
  url: string,
  signal?: AbortSignal,
) {
  const r = await response(url, signal);
  const audio = await ctx.decodeAudioData(await r.arrayBuffer());
  signal?.throwIfAborted();
  return audio;
}
function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted();
    function abort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}
export async function withRetry<T>(
  fn: () => T | Promise<T>,
  {
    attempts = 3,
    baseMs = 150,
    signal,
  }: { attempts?: number; baseMs?: number; signal?: AbortSignal } = {},
) {
  for (let i = 1; ; i++) {
    signal?.throwIfAborted();
    try {
      return await fn();
    } catch (e) {
      signal?.throwIfAborted();
      if (
        i >= attempts ||
        (e instanceof Error &&
          "status" in e &&
          typeof e.status === "number" &&
          e.status >= 400 &&
          e.status < 500) ||
        e instanceof SyntaxError
      )
        throw e;
      await wait(baseMs * 2 ** (i - 1) + Math.random() * baseMs, signal);
    }
  }
}
export async function loadAll(
  manifest: unknown,
  {
    ctx,
    signal,
    onProgress = () => {},
    sequential = false,
  }: {
    ctx: BaseAudioContext;
    signal: AbortSignal;
    sequential?: boolean;
    onProgress?: (done: number, total: number, id: string) => void;
  },
) {
  const batch = new AbortController();
  const active = AbortSignal.any([signal, batch.signal]);
  const files = manifestSchema.parse(manifest);
  const entries: Partial<Assets> = {};
  let done = 0;
  async function item({
    id,
    type,
    url,
  }: z.infer<typeof manifestSchema>[number]) {
    await withRetry(
      async () => {
        const attempt = AbortSignal.any([active, AbortSignal.timeout(3000)]);
        if (type === "image") {
          entries[id] = await loadImage(url, attempt);
          return;
        }
        if (type === "audio") {
          entries[id] = await loadAudio(ctx, url, attempt);
          return;
        }
        entries[id] = arenaSchema.parse(await loadJson(url, attempt));
      },
      { signal: active },
    );
    active.throwIfAborted();
    onProgress(++done, files.length, id);
  }
  try {
    if (sequential) {
      for (const file of files) await item(file);
    } else await Promise.all(files.map(item));
    const { sheet, arenas, fired, hit, exploded } = entries;
    if (!sheet || !arenas || !fired || !hit || !exploded)
      throw Error("Неповний маніфест");
    return { sheet, arenas, fired, hit, exploded };
  } catch (e) {
    batch.abort();
    throw e;
  }
}
