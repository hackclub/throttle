import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cacheLife } from "next/cache";

// The guides on /guides. To add one: put <slug>.md in src/content/guides (it
// starts with a "# " title), its pictures in public/art/guides/<slug>/, and add
// an entry here. Both pages are built from this list.

export type Guide = {
  slug: string;
  title: string;
  /** Page title, without "· Throttle". */
  metaTitle: string;
  summary: string;
  author: { name: string; href: string };
  /** The program it was first written for, when it's a copy. */
  from: string;
  sourceUrl: string;
  filesUrl: string;
  tags: string[];
  /** File name inside public/art/guides/<slug>/, and what it shows. */
  cover: { file: string; alt: string };
};

export const GUIDES: Guide[] = [
  {
    slug: "flight-controller",
    title: "How to make a flight controller (from scratch)",
    metaTitle: "How to make a flight controller",
    summary:
      "design your own flight controller pcb in KiCad, all the way from picking the chips to ordering it. this one is made for a rocket",
    author: { name: "@NotARoomba", href: "https://github.com/notaroomba" },
    from: "Blueprint",
    sourceUrl: "https://blueprint.hackclub.com/starter-projects/flightcontroller",
    filesUrl: "https://github.com/notaroomba/simpleflightcontroller",
    tags: ["Advanced", "PCB", "KiCad", "STM32"],
    cover: {
      file: "50d7618ce15309279a6206f3cdfa7024a8a57cb3_pcb_final_complete.webp",
      alt: "3D render of the finished flight controller board",
    },
  },
];

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}

export function guidePicture(guide: Guide, file: string): string {
  return `/art/guides/${guide.slug}/${file}`;
}

// Both reads spell out their folder so the standalone build (Docker) copies the
// markdown along with the server.

/** The guide's markdown, split into its "# " title and everything after it. */
export function readGuide(guide: Guide): { heading: string; body: string } {
  const text = readFileSync(
    join(process.cwd(), "src", "content", "guides", `${guide.slug}.md`),
    "utf8",
  ).replace(/\r\n/g, "\n");
  const match = text.match(/^\s*# (.+)\n/);
  if (!match) return { heading: guide.title, body: text };
  return { heading: match[1].trim(), body: text.slice(match[0].length) };
}

/** Rough minutes to read the words; pictures, code and link addresses don't count. */
export function readingMinutes(guide: Guide): number {
  const words = readGuide(guide)
    .body.replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\]\([^)]*\)/g, "]")
    .replace(/^ {4,}[^-\s].*$/gm, " ")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
  return Math.max(1, Math.round(words.length / 200));
}

export type Size = { width: number; height: number };

/**
 * Width and height of each picture in a guide's folder, so the page doesn't jump
 * while they load. Cached: reading binary files during a render isn't allowed.
 */
export async function pictureSizes(slug: string): Promise<Record<string, Size>> {
  "use cache";
  cacheLife("max");
  const folder = join(process.cwd(), "public", "art", "guides", slug);
  const sizes: Record<string, Size> = {};
  for (const name of readdirSync(folder)) {
    if (name.endsWith(".webp")) {
      sizes[`/art/guides/${slug}/${name}`] = webpSize(readFileSync(join(folder, name)));
    }
  }
  return sizes;
}

function webpSize(b: Buffer): Size {
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  if (kind === "VP8L") {
    const bits = b.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
  }
  return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
}
