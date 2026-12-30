import "server-only";
import { r2Configured, r2PublicUrl } from "@/lib/r2";
import { isUploadUrl } from "@/lib/upload-rules";
import { uploadDir } from "@/lib/uploads";

export type PictureSource = { src: string; unoptimized: boolean };

// The one remote host next.config.ts lets the image optimizer fetch uploads from.
const OPTIMIZABLE = "https://throttle.hackclub-assets.com/photos/";

/** What to give next/image for a stored photo URL. Null when it isn't one of our photos, or can't be shown. */
export function pictureSource(url: string | null): PictureSource | null {
  if (!url || !isUploadUrl(url, "photo") || url.endsWith(".heic")) return null;
  // Once uploads are on R2, /files/... only redirects there, which the optimizer won't follow for our own paths.
  const src =
    url.startsWith("/files/") && !uploadDir() && r2Configured() ? r2PublicUrl(url.slice("/files/".length)) : url;
  // Any other remote host would make next/image throw, so those are shown as they are.
  return { src, unoptimized: !src.startsWith("/") && !src.startsWith(OPTIMIZABLE) };
}
