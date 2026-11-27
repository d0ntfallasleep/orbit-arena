async function response(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) {
    const e = new Error(`HTTP ${r.status}: ${url}`);
    e.status = r.status;
    throw e;
  }
  return r;
}
export async function fetchJson(url, signal) {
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
export async function loadImage(url, signal) {
  const r = await response(url, signal);
  const image = await createImageBitmap(await r.blob());
  if (signal?.aborted) {
    image.close();
    signal.throwIfAborted();
  }
  return image;
}
export async function loadAudio(ctx, url, signal) {
  const r = await response(url, signal);
  const audio = await ctx.decodeAudioData(await r.arrayBuffer());
  signal?.throwIfAborted();
  return audio;
}
function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", abort, { once: true });
  });
}
export async function withRetry(
  fn,
  { attempts = 3, baseMs = 150, signal } = {},
) {
  for (let i = 1; ; i++) {
    signal?.throwIfAborted();
    try {
      return await fn();
    } catch (e) {
      signal?.throwIfAborted();
      if (
        i >= attempts ||
        (e.status >= 400 && e.status < 500) ||
        e instanceof SyntaxError
      )
        throw e;
      await wait(baseMs * 2 ** (i - 1) + Math.random() * baseMs, signal);
    }
  }
}
export async function loadAll(
  manifest,
  { ctx, signal, onProgress = () => {}, sequential = false },
) {
  const batch = new AbortController();
  const active = AbortSignal.any([signal, batch.signal]);
  const entries = {};
  let done = 0;
  async function item({ id, type, url }) {
    entries[id] = await withRetry(
      async () => {
        const attempt = AbortSignal.any([active, AbortSignal.timeout(3000)]);
        if (type === "image") return loadImage(url, attempt);
        if (type === "audio") return loadAudio(ctx, url, attempt);
        return loadJson(url, attempt);
      },
      { signal: active },
    );
    active.throwIfAborted();
    onProgress(++done, manifest.length, id);
  }
  try {
    if (sequential) {
      for (const file of manifest) await item(file);
    } else await Promise.all(manifest.map(item));
    return entries;
  } catch (e) {
    batch.abort();
    throw e;
  }
}
