import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { formatDate } from "@/lib/format";
import { formatHoursExact, minutesToHours } from "@/lib/tiers";

type Entry = {
  createdAt: Date;
  minutes: number;
  phase: "design" | "build";
  body: string;
  photos: string[];
};

type Node = {
  type: string;
  url?: string;
  value?: string;
  children?: Node[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

/** "/files/x" but not "//host/x". */
const isSitePath = (url: string) => url.startsWith("/") && !url.startsWith("//");

// react-markdown is a plain synchronous function, so a plugin can hand us the same
// tree the site renders from, without pulling in a parser of our own.
function parse(markdown: string): Node {
  let tree: Node = { type: "root" };
  Markdown({
    children: markdown,
    remarkPlugins: [remarkGfm, () => (root: unknown) => void (tree = structuredClone(root) as Node)],
  });
  return tree;
}

/**
 * Makes links and images in an entry work on GitHub, by putting the site's address
 * in front of site paths. Only link nodes are touched, so code stays as written.
 */
function absoluteLinks(body: string, origin: string): string {
  const inserts: number[] = [];
  let closing = "";

  function visit(node: Node) {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start !== undefined && end !== undefined) {
      const raw = body.slice(start, end);
      if ((node.type === "link" || node.type === "image") && node.url && isSitePath(node.url)) {
        // A link's text can hold an image with its own address, so look after it.
        const from = node.children?.at(-1)?.position?.end.offset ?? start;
        const match = /\]\(\s*<?(?=\/)/.exec(body.slice(from, end));
        if (match) inserts.push(from + match.index + match[0].length);
      } else if (node.type === "definition" && node.url && isSitePath(node.url)) {
        const match = /\]:\s*<?(?=\/)/.exec(raw);
        if (match) inserts.push(start + match.index + match[0].length);
      } else if (node.type === "html") {
        for (const match of raw.matchAll(/\b(?:src|href)\s*=\s*["']?(?=\/(?!\/))/gi)) {
          inserts.push(start + match.index + match[0].length);
        }
      }
      // An entry that ends inside a code block or comment would swallow the ones after it.
      if (end === body.length) {
        const fence = /^(`{3,}|~{3,})/.exec(raw)?.[1];
        if (node.type === "code" && fence) {
          const last = raw.split("\n").slice(1).at(-1)?.replace(/^[\s>]*/, "").trimEnd() ?? "";
          if (!(last.startsWith(fence) && last === fence[0].repeat(last.length))) closing = `\n${fence}`;
        } else if (node.type === "html" && raw.startsWith("<!--") && !raw.includes("-->")) {
          closing = "\n-->";
        }
      }
    }
    node.children?.forEach(visit);
  }
  visit(parse(body));

  let out = body;
  for (const at of inserts.sort((a, b) => b - a)) out = out.slice(0, at) + origin + out.slice(at);
  return out + closing;
}

const escapeText = (text: string) => text.replace(/\s+/g, " ").replace(/[\\`*_[\]<>#&~|!]/g, "\\$&");

/**
 * The journal as a JOURNAL.md, oldest entry first. It goes in a public repo, so
 * pass entries that have been through withoutLapses.
 */
export function journalMarkdown({
  title,
  projectUrl,
  origin,
  entries,
}: {
  title: string;
  projectUrl: string;
  origin: string;
  entries: Entry[];
}): string {
  const total = entries.reduce((sum, e) => sum + e.minutes, 0);
  const blocks = [
    `# ${escapeText(title)} journal`,
    `[This project on Throttle](${projectUrl})`,
    `Total journal time: ${formatHoursExact(minutesToHours(total))}`,
  ];

  for (const entry of [...entries].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const phase = entry.phase === "design" ? "Design" : "Build";
    blocks.push(
      `## ${formatDate(entry.createdAt)} · ${formatHoursExact(minutesToHours(entry.minutes))} · ${phase}`,
      absoluteLinks(entry.body.replace(/\r\n?/g, "\n").replace(/\s+$/, ""), origin),
    );
    entry.photos.forEach((src, i) => {
      const url = isSitePath(src) ? origin + src : src;
      // GitHub can't show HEIC.
      blocks.push(/\.heic$/i.test(url) ? `[Photo ${i + 1} (HEIC)](${url})` : `![Photo ${i + 1}](${url})`);
    });
  }
  return `${blocks.join("\n\n")}\n`;
}
