import type { Metadata } from "next";
import Link from "next/link";
import { GuideTags } from "@/components/guides/GuideTags";
import { GUIDES, guidePicture, pictureSizes, readingMinutes } from "@/lib/guides";

const title = "Guides · Throttle";
const description = "follow one of these for your first project, or just to learn something new";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    type: "website",
    url: "/guides",
    images: [guidePicture(GUIDES[0], GUIDES[0].cover.file)],
  },
};

export default async function GuidesPage() {
  const sizes = await Promise.all(GUIDES.map((g) => pictureSizes(g.slug)));
  return (
    <div className="logbook space-y-6">
      <header>
        <h1 className="text-4xl tracking-tight">Guides</h1>
        <p className="mt-2 max-w-[56ch] text-hc-dark/80">{description}</p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <ul className="space-y-6">
          {GUIDES.map((guide, i) => {
            const cover = guidePicture(guide, guide.cover.file);
            const size = sizes[i][cover];
            return (
              <li
                key={guide.slug}
                className="relative grid overflow-hidden rounded-xl border border-line bg-white transition-colors hover:border-hc-muted has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-hc-blue-dark md:grid-cols-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cover}
                  alt={guide.cover.alt}
                  width={size?.width}
                  height={size?.height}
                  loading={i === 0 ? "eager" : "lazy"}
                  className="aspect-[9/8] h-full w-full border-b border-line object-cover md:border-r md:border-b-0"
                />
                <div className="flex flex-col justify-center gap-4 p-5 sm:p-8">
                  <h2 className="text-2xl leading-snug font-bold sm:text-3xl">
                    <Link
                      href={`/guides/${guide.slug}`}
                      className="outline-none after:absolute after:inset-0"
                    >
                      {guide.title}
                    </Link>
                  </h2>
                  <p className="text-[17px] leading-relaxed text-hc-dark/80">{guide.summary}</p>
                  <GuideTags tags={guide.tags} />
                  <p className="text-sm text-hc-muted">
                    by {guide.author.name}, from {guide.from}
                    <span className="block">about {readingMinutes(guide)} min read</span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>

        <section className="rounded-xl border border-dashed border-line p-5">
          <h2 className="text-lg font-bold">other guides really soon!</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-hc-dark/80">
            we&apos;re working on more. tell us in{" "}
            <a
              href="https://hackclub.com/slack"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm font-bold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hc-blue-dark"
            >
              #throttle
            </a>{" "}
            what you want one for
          </p>
        </section>
      </div>
    </div>
  );
}
