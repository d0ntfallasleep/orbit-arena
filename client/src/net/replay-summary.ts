export function summarize(bytes: ArrayBuffer) {
  const counts = { join: 0, leave: 0, chat: 0 };
  for (const line of new TextDecoder().decode(bytes).split("\n")) {
    if (!line.trim()) continue;
    const e: unknown = JSON.parse(line);
    if (
      typeof e === "object" &&
      e &&
      "type" in e &&
      (e.type === "join" || e.type === "leave" || e.type === "chat")
    )
      counts[e.type]++;
  }
  return counts;
}
