import "server-only";
import { createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { MB, UPLOAD_RULES, type UploadKind } from "@/lib/upload-rules";

export type { UploadKind };

/**
 * Where uploads live on disk in production (an Orchard/Coolify volume, e.g.
 * /data/uploads). Unset means: R2 if configured, else public/uploads in dev.
 */
export function uploadDir(): string | null {
  return process.env.UPLOAD_DIR?.trim() || null;
}

/**
 * Writes an uploaded file to disk and returns its URL. With UPLOAD_DIR set it
 * goes to <UPLOAD_DIR>/<kind>s/ and is served by /files/...; otherwise (local
 * dev) to public/uploads. Throws a user-facing Error if the file is rejected.
 */
export async function saveUpload(file: File, kind: UploadKind): Promise<string> {
  const rule = UPLOAD_RULES[kind];
  const ext = Object.hasOwn(rule.types, file.type) ? rule.types[file.type] : undefined;

  if (!ext) throw new Error(`${rule.label} must be ${rule.allowed}.`);
  if (file.size === 0) throw new Error("That file is empty.");
  if (file.size > rule.maxBytes) {
    throw new Error(`${rule.label} can be up to ${rule.maxBytes / MB} MB.`);
  }

  const name = `${crypto.randomUUID()}.${ext}`;
  const root = uploadDir();
  // Runtime-only paths: tell the bundler not to trace them into the build.
  const dir = root
    ? path.join(/*turbopackIgnore: true*/ root, `${kind}s`)
    : path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });

  // Write to a temp name first so a half-written file is never served.
  const final = path.join(/*turbopackIgnore: true*/ dir, name);
  const partial = `${final}.part`;
  try {
    await pipeline(
      Readable.fromWeb(file.stream() as import("node:stream/web").ReadableStream),
      createWriteStream(partial),
    );
    await rename(partial, final);
  } catch (err) {
    await rm(partial, { force: true });
    throw err;
  }

  return root ? `/files/${kind}s/${name}` : `/uploads/${name}`;
}
