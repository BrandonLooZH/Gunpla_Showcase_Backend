import type { Multipart } from "@fastify/multipart";
import { Readable } from "node:stream";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Reads every part of a multipart request: text fields + image files
export async function readMultipart(parts: AsyncIterableIterator<Multipart>) {
  const fields: Record<string, string> = {};
  const files: Buffer[] = [];

  for await (const part of parts) {
    if (part.type === "file") {
      const buf = await part.toBuffer(); // must consume the stream either way
      if (!part.filename || buf.length === 0) continue; // empty file input
      if (!ALLOWED_TYPES.includes(part.mimetype)) {
        throw Object.assign(new Error("Only jpeg, png and webp images are allowed"), {
          statusCode: 415,
        });
      }
      files.push(buf);
    } else {
      fields[part.fieldname] = String(part.value);
    }
  }
  return { fields, files };
}

export function toStreams(files: Buffer[]): Readable[] {
  return files.map((buf) => Readable.from(buf));
}