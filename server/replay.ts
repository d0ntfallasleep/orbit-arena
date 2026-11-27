import { createReadStream, createWriteStream } from "node:fs";
import { createInterface } from "node:readline";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
export function matchLog(file: string) {
  const input = new Transform({
    writableObjectMode: true,
    transform(event, enc, done) {
      done(null, `${JSON.stringify(event)}\n`);
    },
  });
  const finished = pipeline(input, createWriteStream(file, { flags: "wx" }));
  return { input, finished };
}
export async function* replay(file: string): AsyncGenerator<unknown> {
  const stream = createReadStream(file);
  const lines = createInterface({
    input: stream,
    crlfDelay: Number.POSITIVE_INFINITY,
  });
  try {
    for await (const line of lines) if (line) yield JSON.parse(line);
  } finally {
    lines.close();
    stream.destroy();
  }
}
