import type { ReactElement } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Size } from "@/lib/guides";

// The prose style of components/Markdown.tsx, sized for one long guide. That one
// only shows uploaded pictures, so guides need their own renderer. Server only.

export type Heading = { id: string; text: string; level: 1 | 2 };

type Node = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
};

const prose = [
  "text-[17px] leading-[1.65] text-hc-dark [overflow-wrap:anywhere] [&>*+*]:mt-4",
  "[&_h2]:text-2xl [&_h2]:font-bold [&_h2]:leading-snug [&>h2]:mt-12 [&>h2]:border-t [&>h2]:border-line [&>h2]:pt-8",
  "[&_h3]:text-xl [&_h3]:font-bold [&_h3]:leading-snug [&>h3]:mt-10",
  "[&_h4]:text-lg [&_h4]:font-bold [&_h4]:leading-snug [&>h4]:mt-8 [&_h5]:font-bold [&>h5]:mt-6",
  "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-6 [&_li+li]:mt-1 [&_li>ul]:mt-1 [&_li>ol]:mt-1 [&_li>p+p]:mt-3 [&_li>pre]:mt-3",
  "[&_a]:text-hc-blue-dark [&_a]:underline [&_a]:underline-offset-2 [&_a]:transition-colors [&_a:hover]:text-hc-dark",
  "[&_a]:rounded-sm [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_a:focus-visible]:outline-hc-blue-dark",
  "[&_strong]:font-bold",
  "[&_code]:rounded [&_code]:border [&_code]:border-line [&_code]:bg-mist [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-[0.9em]",
  // Blue on the darker code fill is too faint to read.
  "[&_a_code]:bg-transparent",
  "[&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-line [&_pre]:bg-mist [&_pre]:p-3 [&_pre]:text-sm",
  "[&_pre_code]:border-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[1em] [&_pre_code]:[overflow-wrap:normal]",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-line [&_blockquote]:pl-3",
  "[&_hr]:border-line [&>hr]:my-8",
  "[&_del]:text-hc-muted",
].join(" ");

function textOf(node: Node): string {
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(textOf).join("");
}

export function headingId(text: string, taken: Set<string>): string {
  const base =
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/[\s-]+/g, "-") || "section";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

/** The "#" link that shows up beside a heading on hover or keyboard focus. */
export function HeadingLink({ id, text }: { id: string; text: string }) {
  return (
    <a
      href={`#${id}`}
      aria-label={`Link to ${text}`}
      className="ml-2 inline-block rounded-sm px-1 font-normal text-hc-muted no-underline opacity-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-hc-blue-dark [@media(hover:none)]:opacity-100"
    >
      #
    </a>
  );
}

/**
 * Gives every heading an id and moves it one level down (the page already has
 * its h1), and numbers the pictures. Fills `headings` for the contents list.
 */
function prepare({ headings, taken }: { headings: Heading[]; taken: Set<string> }) {
  return () => (tree: Node) => {
    let pictures = 0;
    const walk = (node: Node) => {
      const level = node.tagName?.match(/^h([1-6])$/)?.[1];
      if (level) {
        const text = textOf(node).trim();
        const id = headingId(text, taken);
        node.tagName = `h${Math.min(Number(level) + 1, 6)}`;
        node.properties = { ...node.properties, id };
        if (level === "1" || level === "2") {
          headings.push({ id, text, level: Number(level) as 1 | 2 });
        }
      }
      if (node.tagName === "img") {
        pictures += 1;
        node.properties = { ...node.properties, dataNumber: pictures };
      }
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}

const heading = (Tag: "h2" | "h3" | "h4" | "h5" | "h6") =>
  function GuideHeading({ node, id, children }: { node?: unknown; id?: string; children?: React.ReactNode }) {
    return (
      <Tag id={id} className="group scroll-mt-20 lg:scroll-mt-6">
        {children}
        {id && <HeadingLink id={id} text={textOf(node as Node).trim()} />}
      </Tag>
    );
  };

const componentsFor = (sizes: Record<string, Size>): Components => ({
  h2: heading("h2"),
  h3: heading("h3"),
  h4: heading("h4"),
  h5: heading("h5"),
  h6: heading("h6"),
  // A plain link to the file; ImageViewer turns it into the full-screen viewer.
  img: ({ node, src, alt }) => {
    if (typeof src !== "string") return null;
    const size = sizes[src];
    const number = Number(node?.properties.dataNumber);
    // "alt text" is a placeholder left in the source, which says nothing aloud.
    const label = alt && alt !== "alt text" ? alt : `Screenshot ${number} from the guide`;
    return (
      <a href={src} data-zoom className="mb-1 block w-fit max-w-full cursor-zoom-in">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={label}
          width={size?.width}
          height={size?.height}
          loading={number === 1 ? "eager" : "lazy"}
          decoding="async"
          className="h-auto max-w-full rounded-lg border border-line"
        />
      </a>
    );
  },
  a: ({ href = "", children }) => {
    // "www.lcsc.com" has no https:// in the text and would point inside our site.
    const url = href.startsWith("www.") ? `https://${href}` : href;
    const internal = url.startsWith("#") || (url.startsWith("/") && !url.startsWith("//"));
    return internal ? (
      <a href={url}>{children}</a>
    ) : (
      <a href={url} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
});

/**
 * Renders a guide's body and lists its chapters (h1) and sections (h2).
 * ReactMarkdown is called as a function so the list is complete when this returns.
 */
export function renderGuide(
  body: string,
  taken: Set<string>,
  sizes: Record<string, Size>,
): { content: ReactElement; headings: Heading[] } {
  const headings: Heading[] = [];
  const markdown = ReactMarkdown({
    children: body,
    // A single ~ means "about" here, never strikethrough.
    remarkPlugins: [[remarkGfm, { singleTilde: false }]],
    rehypePlugins: [prepare({ headings, taken })],
    skipHtml: true,
    components: componentsFor(sizes),
  });
  return { content: <div className={prose}>{markdown}</div>, headings };
}
