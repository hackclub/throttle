import "server-only";
import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3";
import { getR2, r2Configured } from "@/lib/r2";
import { storedFileType } from "@/lib/upload-rules";
import { uploadDir } from "@/lib/uploads";

// For moving from a server volume to R2. While both are set up, files on the
// volume that aren't on R2 yet are copied there under the same name. Nothing is
// deleted from the volume. Once it's gone, /files/... links lead to the copies.

const FOLDERS = ["photos", "videos"];
const TRIES = 3;
// The old server can still take an upload while the new one starts, so look again later.
const LOOK_AGAIN_MS = 10 * 60_000;

/** Never throws: the site works without it, and it runs again on the next start. */
export async function copyUploadsToR2(): Promise<void> {
  const root = uploadDir();
  if (!root || !r2Configured()) return;
  await copyMissing(root);
  setTimeout(() => void copyMissing(root), LOOK_AGAIN_MS).unref();
}

async function copyMissing(root: string): Promise<void> {
  try {
    const onR2 = await sizesOnR2();
    let total = 0;
    let copied = 0;
    let failed = 0;
    for (const folder of FOLDERS) {
      const dir = path.join(/*turbopackIgnore: true*/ root, folder);
      for (const name of await namesIn(dir)) {
        const type = storedFileType(folder, name);
        if (!type) continue;
        total++;
        const key = `${folder}/${name}`;
        const file = path.join(/*turbopackIgnore: true*/ dir, name);
        try {
          const { size } = await stat(file);
          if (onR2.get(key) === size) continue;
          await copyFile(file, key, type, size);
          copied++;
        } catch (err) {
          failed++;
          console.error(`[uploads] couldn't copy ${key} to R2`, err);
        }
      }
    }
    if (failed > 0) {
      console.error(`[uploads] ${failed} of ${total} files on the volume are NOT on R2. Keep the volume and restart to try again.`);
    } else {
      console.log(`[uploads] all ${total} files on the volume are on R2 (${copied} copied just now)`);
    }
  } catch (err) {
    console.error("[uploads] couldn't copy the volume to R2. Keep the volume and check the R2_* values.", err);
  }
}

async function sizesOnR2(): Promise<Map<string, number>> {
  const sizes = new Map<string, number>();
  let next: string | undefined;
  do {
    const page = await getR2().send(
      new ListObjectsV2Command({ Bucket: process.env.R2_BUCKET, ContinuationToken: next }),
    );
    for (const { Key, Size } of page.Contents ?? []) if (Key) sizes.set(Key, Size ?? -1);
    next = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (next);
  return sizes;
}

async function namesIn(dir: string): Promise<string[]> {
  try {
    return await readdir(dir);
  } catch (err) {
    // No one has uploaded that kind of file yet.
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

async function copyFile(file: string, key: string, type: string, size: number): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      // A stream can only be read once, so each try opens the file again.
      await getR2().send(
        new PutObjectCommand({
          Bucket: process.env.R2_BUCKET,
          Key: key,
          Body: createReadStream(file),
          ContentType: type,
          ContentLength: size,
        }),
      );
      return;
    } catch (err) {
      if (attempt === TRIES) throw err;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}
