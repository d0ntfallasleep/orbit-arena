export function numberOfTokens(bucket, now) {
  bucket.tokens = Math.min(
    20,
    bucket.tokens + ((now - bucket.time) * 10) / 1000,
  );
  bucket.time = now;
  if (bucket.tokens < 1) return false;
  bucket.tokens--;
  return true;
}
export function shortText(value, max) {
  return typeof value === "string" && !!value.trim() && value.length <= max;
}
export function parse(raw) {
  const m = JSON.parse(raw);
  if (!m || m.v !== 0) throw Error("version");
  if (m.type === "join" && shortText(m.room, 64) && shortText(m.name, 24))
    return { type: m.type, room: m.room, name: m.name.trim() };
  if (m.type === "chat" && shortText(m.text, 240))
    return { type: m.type, text: m.text.trim() };
  if (m.type === "leave") return { type: "leave" };
  throw Error("message");
}
