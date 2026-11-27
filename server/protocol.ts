export function numberOfTokens(
  bucket: { time: number; tokens: number },
  now: number,
) {
  bucket.tokens = Math.min(
    20,
    bucket.tokens + ((now - bucket.time) * 10) / 1000,
  );
  bucket.time = now;
  if (bucket.tokens < 1) return false;
  bucket.tokens--;
  return true;
}
