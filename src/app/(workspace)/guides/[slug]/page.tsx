import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Contents } from "@/components/guides/Contents";
import { headingId, HeadingLink, renderGuide, type Heading } from "@/components/guides/GuideMarkdown";
import { ImageViewer } from "@/components/guides/ImageViewer";
import { ReadingProgress } from "@/components/guides/ReadingProgress";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { getGuide, guidePicture, GUIDES, pictureSizes, readGuide } from "@/lib/guides";

type Props = { params: Promise<{ slug: string }> };

// Every guide is prerendered whole, so it reads without JavaScript. That matters
// more here than showing a placeholder while navigating to it.
export const instant = false;

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = getGuide((await params).slug);
  if (!guide) return {};
  const title = `${guide.metaTitle} · Throttle`;
  const description = guide.summary;
  return {
    title,
    description,
    alternates: { canonical: guide.sourceUrl },
    openGraph: {
      title,
      description,
      type: "article",
      url: `/guides/${guide.slug}`,
      images: [guidePicture(guide, guide.cover.file)],
    },
  };
}

const ARTICLE = "guide";

export default async function GuidePage({ params }: Props) {
  const guide = getGuide((await params).slug);
  if (!guide) notFound();

  const { heading, body } = readGuide(guide);
  const taken = new Set<string>([ARTICLE]);
  const titleId = headingId(heading, taken);
  const { content, headings } = renderGuide(body, taken, await pictureSizes(guide.slug));
  const contents: Heading[] = [{ id: titleId, text: heading, level: 1 }, ...headings];

  return (
    <div className="logbook space-y-4">
      <ReadingProgress target={ARTICLE} />
      <Link
        href="/guides"
        className="inline-flex items-center gap-1 rounded-sm text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hc-blue-dark"
      >
        <Icon name="chevron-left" />
        Guides
      </Link>

      {/* One column on phones, so the contents button can stick for the whole guide. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-y-4 lg:grid-cols-[16rem_minmax(0,40rem)] lg:justify-center lg:gap-x-10">
        <div className="contents lg:block">
          <Contents headings={contents} />
        </div>

        <article
          id={ARTICLE}
          className="-mx-4 min-w-0 border-y border-line bg-white px-4 py-6 sm:mx-0 sm:rounded-lg sm:border sm:p-8 lg:p-10"
        >
          <div className="mx-auto max-w-[34rem]">
            <h1 id={titleId} className="group scroll-mt-20 text-3xl leading-tight tracking-tight sm:text-4xl lg:scroll-mt-6">
              {heading}
              <HeadingLink id={titleId} text={heading} />
            </h1>

            <aside aria-label="Credit" className="mt-5 mb-6 rounded-lg border border-line bg-mist p-4 text-[15px] leading-relaxed">
              <p>
                written by <Outside href={guide.author.href}>{guide.author.name}</Outside> for{" "}
                {guide.from}, another Hack Club program. its copied here as it is, so all credit goes
                to them!
              </p>
              <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                <Outside href={guide.sourceUrl}>Original on {guide.from}</Outside>
                <Outside href={guide.filesUrl}>Project files</Outside>
              </p>
            </aside>

            {content}

            <div className="mt-12 flex flex-col items-start gap-4 rounded-lg border border-line bg-mist p-5">
              <p>
                building this for throttle? change something and make it your own, and journal while
                you do it!
              </p>
              <Button href="/projects/new" variant="secondary">
                New aircraft
              </Button>
            </div>
            <Link
              href="/guides"
              className="mt-6 inline-flex items-center gap-1 rounded-sm text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hc-blue-dark"
            >
              <Icon name="chevron-left" />
              All guides
            </Link>
          </div>
        </article>
      </div>
      <ImageViewer target={ARTICLE} />
    </div>
  );
}

function Outside({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="rounded-sm font-bold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hc-blue-dark"
    >
      {children}
    </a>
  );
}
