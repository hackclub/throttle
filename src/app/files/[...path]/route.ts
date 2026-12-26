import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { r2Configured, r2PublicUrl } from "@/lib/r2";
import { storedFileType } from "@/lib/upload-rules";
import { uploadDir } from "@/lib/uploads";

// Serves uploads stored on the server volume (UPLOAD_DIR): /files/photos/<id>.jpg
// File names are random UUIDs, so like a public bucket, anyone with the link can
// view the file. Range requests are supported so videos can seek.

function notFound() {
  return new Response("Not found", { status: 404 });
}

/** Once uploads are on R2, links to the volume lead to the copy there. */
function missing(folder: string, name: string) {
  if (!r2Configured()) return notFound();
  return new Response(null, {
    status: 307,
    headers: { Location: r2PublicUrl(`${folder}/${name}`), "Cache-Control": "public, max-age=3600" },
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const parts = (await params).path;
  if (parts.length !== 2) return notFound();
  const [folder, name] = parts;
  const mime = storedFileType(folder, name);
  if (!mime) return notFound();

  const root = uploadDir();
  if (!root) return missing(folder, name);

  const file = path.join(/*turbopackIgnore: true*/ root, folder, name);
  let size: number;
  try {
    const info = await stat(file);
    if (!info.isFile()) return missing(folder, name);
    size = info.size;
  } catch {
    return missing(folder, name);
  }

  const headers = new Headers({
    "Content-Type": mime,
    "Accept-Ranges": "bytes",
    // Names never change, so the file at a URL never changes either.
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });

  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end || start >= size) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
    return new Response(stream, { status: 206, headers });
  }

  headers.set("Content-Length", String(size));
  const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
  return new Response(stream, { status: 200, headers });
}
