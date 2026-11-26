import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cx } from "@/components/ui/cx";
import { isUploadUrl } from "@/lib/upload-rules";

// Hand-rolled prose style. Raw HTML is dropped (skipHtml) and react-markdown's
// default urlTransform strips javascript: and friends.
// Body size per context: journal entries and notes stay compact, docs read larger.
const SIZE = {
  base: "text-[15px] leading-relaxed [&>*+*]:mt-3 [&_h1]:text-xl [&_h2]:text-lg",
  doc: "text-[17px] leading-[1.65] [&>*+*]:mt-4 [&_h1]:text-2xl [&_h2]:text-xl [&_h3]:text-lg",
} as const;

const prose = [
  "text-hc-dark break-words",
  "[&_h1]:font-bold [&_h1]:leading-snug",
  "[&_h2]:font-bold [&_h2]:leading-snug",
  "[&_h3]:font-bold [&_h3]:leading-snug [&_h4]:font-bold",
  "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li+li]:mt-1 [&_li>ul]:mt-1 [&_li>ol]:mt-1",
  "[&_a]:text-hc-blue-dark [&_a]:underline [&_a]:underline-offset-2 [&_a]:transition-colors [&_a:hover]:text-hc-dark",
  "[&_strong]:font-bold",
  "[&_code]:rounded [&_code]:border [&_code]:border-line [&_code]:bg-mist [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-[0.9em]",
  "[&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-line [&_pre]:bg-mist [&_pre]:p-3 [&_pre]:text-sm",
  "[&_pre_code]:border-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:text-[1em]",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-line [&_blockquote]:pl-3 [&_blockquote]:text-hc-dark/70",
  "[&_hr]:border-line",
  "[&_img]:max-w-full [&_img]:rounded-lg",
  "[&_table]:w-full [&_table]:border-collapse [&_table]:text-sm",
  "[&_th]:border-b [&_th]:border-line [&_th]:py-1.5 [&_th]:pr-3 [&_th]:text-left [&_th]:font-medium",
  "[&_td]:border-b [&_td]:border-line [&_td]:py-1.5 [&_td]:pr-3",
  "[&_input[type=checkbox]]:mr-1.5 [&_input[type=checkbox]]:align-middle",
].join(" ");

// Same-site paths ("/docs/tiers", "#safety") stay in the tab; anything else opens a new one.
function isInternal(href: string | undefined): boolean {
  if (!href) return false;
  return href.startsWith("#") || (href.startsWith("/") && !href.startsWith("//"));
}

const components: Components = {
  // Images only from our own uploads. An image from anywhere else would let its
  // owner see the IP address and browser of everyone who opens the page, such as
  // a reviewer opening a journal entry.
  img: ({ src, alt }) =>
    typeof src === "string" && isUploadUrl(src, "photo") ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt ?? ""} loading="lazy" referrerPolicy="no-referrer" />
    ) : (
      <span className="text-hc-muted">[image not shown: add photos with the photo field]</span>
    ),
  a: ({ href, children }) =>
    isInternal(href) ? (
      <a href={href}>{children}</a>
    ) : (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ),
};

/** Renders user markdown (GFM). Works in server and client components. */
export function Markdown({
  children,
  className,
  size = "base",
}: {
  children: string;
  className?: string;
  size?: keyof typeof SIZE;
}) {
  return (
    <div className={cx(prose, SIZE[size], className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
