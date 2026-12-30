import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { JournalFeed } from "@/components/explore/JournalFeed";
import { ProjectCard } from "@/components/explore/ProjectCard";
import { buttonClass } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { cx } from "@/components/ui/cx";
import { getCurrentUser } from "@/lib/auth/session";
import { CATEGORY_LABEL, type AircraftCategory } from "@/lib/categories";
import {
  JOURNAL_PAGE,
  MAX_SHOWN,
  PROJECT_PAGE,
  listExploreJournals,
  listExploreProjects,
  listExploreTypes,
  listStaffPicks,
  type ExploreSort,
} from "@/lib/explore";

const title = "Explore · Throttle";
const description = "see what teens are building and flying on throttle";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", url: "/explore" },
  // Makers are teens, so keep their work out of search, like project pages.
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const SORTS: { key: ExploreSort; label: string }[] = [
  { key: "updated", label: "Recently updated" },
  { key: "liked", label: "Most liked" },
  { key: "hours", label: "Most hours" },
];

type Query = { journals: boolean; q: string; type: AircraftCategory | null; sort: ExploreSort; show: number };

function parseQuery(params: Awaited<SearchParams>): Query {
  const one = (key: string) => [params[key] ?? ""].flat()[0];
  const journals = one("tab") === "journals";
  const page = journals ? JOURNAL_PAGE : PROJECT_PAGE;
  const type = one("type");
  const show = /^\d{1,6}$/.test(one("show")) ? Number(one("show")) : page;
  return {
    journals,
    // Postgres can't take a null character.
    q: Array.from(one("q").replaceAll("\0", "").trim()).slice(0, 80).join("").trim(),
    type: Object.hasOwn(CATEGORY_LABEL, type) ? (type as AircraftCategory) : null,
    sort: SORTS.find((s) => s.key === one("sort"))?.key ?? "updated",
    show: Math.min(MAX_SHOWN, Math.max(page, show)),
  };
}

/** The projects tab's address. Defaults stay out of it. */
function projectsHref({ q, type, sort, show }: Partial<Query>): string {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (type) params.set("type", type);
  if (sort && sort !== "updated") params.set("sort", sort);
  if (show && show > PROJECT_PAGE) params.set("show", String(show));
  return params.size ? `/explore?${params}` : "/explore";
}

export default function ExplorePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="logbook space-y-6">
      <header>
        <h1 className="text-4xl tracking-tight">Explore</h1>
        <p className="mt-2 max-w-[56ch] text-hc-dark/80">
          see what everyone is building on throttle! open any project to read its journal and get some ideas
        </p>
      </header>
      <Suspense fallback={<Skeleton />}>
        <Explore searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const chip =
  "inline-flex h-10 items-center rounded-md border px-3 text-sm whitespace-nowrap transition-colors " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40";

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={cx(chip, active ? "border-hc-dark bg-hc-dark text-on-color" : "border-line bg-white hover:border-hc-muted")}
    >
      {children}
    </Link>
  );
}

function ShowMore({ href }: { href: string }) {
  return (
    <div className="flex justify-center">
      <Link href={href} scroll={false} className={buttonClass({ variant: "secondary" })}>
        Show more
      </Link>
    </div>
  );
}

const emptyBox = "rounded-lg border border-line bg-white px-5 py-10 text-center text-hc-dark/80";
const grid = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3";

async function Explore({ searchParams }: { searchParams: SearchParams }) {
  // Reading the session looks at the clock, which can only happen for a real request.
  await connection();
  const query = parseQuery(await searchParams);
  const viewer = await getCurrentUser();
  const tabs = [
    { label: "Projects", href: "/explore", active: !query.journals },
    { label: "Journals", href: "/explore?tab=journals", active: query.journals },
  ];
  const body = query.journals
    ? await journalsTab(query.show, viewer?.id ?? null)
    : await projectsTab(query, viewer?.id ?? null);

  return (
    <div className="space-y-6">
      <nav aria-label="Explore sections" className="flex gap-6 border-b border-line">
        {tabs.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            aria-current={t.active ? "page" : undefined}
            className={cx(
              "-mb-px inline-flex h-10 items-center border-b-2 focus-visible:ring-2 focus-visible:ring-hc-blue/40 focus-visible:outline-none",
              t.active ? "border-hc-red font-bold" : "border-transparent text-hc-muted hover:text-hc-dark",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {body}
    </div>
  );
}

async function projectsTab(query: Query, viewerId: string | null) {
  const { q, type, sort, show } = query;
  const signedIn = viewerId !== null;
  const plain = !q && !type && sort === "updated";
  const [picks, types] = await Promise.all([plain ? listStaffPicks(viewerId) : [], listExploreTypes(viewerId)]);
  const { cards, more } = await listExploreProjects({
    viewerId,
    q,
    type,
    sort,
    show,
    exclude: picks.map((p) => p.id),
  });
  // A type from the address with nothing in it still needs its chip, so it can be seen and cleared.
  const chips = type && !types.includes(type) ? [...types, type] : types;

  return (
    <>
      {picks.length > 0 && (
        <section aria-labelledby="picks" className="space-y-3">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2 id="picks" className="text-2xl font-bold">
              Staff picks
            </h2>
            <p className="text-sm text-hc-muted">our favourites rn</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2">
            {picks.map((card, i) => (
              <ProjectCard key={card.id} card={card} signedIn={signedIn} pick eager={i < 2} />
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-3">
        <Form action="/explore" role="search">
          {type && <input type="hidden" name="type" value={type} />}
          {sort !== "updated" && <input type="hidden" name="sort" value={sort} />}
          {/* Remounts when the address changes, so Back puts the old words back. */}
          <Input
            key={q}
            type="search"
            name="q"
            defaultValue={q}
            maxLength={80}
            enterKeyHint="search"
            aria-label="search projects or makers"
            placeholder="search projects or makers"
            className="h-10 max-w-md"
          />
        </Form>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Filter by type" className="flex flex-wrap gap-1.5">
            <Chip href={projectsHref({ q, sort })} active={!type}>
              All
            </Chip>
            {chips.map((t) => (
              <Chip key={t} href={projectsHref({ q, sort, type: t })} active={type === t}>
                {CATEGORY_LABEL[t]}
              </Chip>
            ))}
          </nav>
          <nav aria-label="Sort" className="flex flex-wrap gap-1.5">
            {SORTS.map((s) => (
              <Chip key={s.key} href={projectsHref({ q, type, sort: s.key })} active={sort === s.key}>
                {s.label}
              </Chip>
            ))}
          </nav>
        </div>
      </div>

      {cards.length > 0 ? (
        <>
          <h2 className="sr-only">Projects</h2>
          <ul className={grid}>
            {cards.map((card, i) => (
              <ProjectCard key={card.id} card={card} signedIn={signedIn} eager={picks.length === 0 && i < 3} />
            ))}
          </ul>
        </>
      ) : (
        picks.length === 0 && (
          <div className={emptyBox}>
            {q || type ? (
              <>
                <p>nothing matches that, try a different search or clear the filters</p>
                <Link href="/explore" className="mt-3 inline-block font-bold text-hc-blue-dark underline underline-offset-2">
                  Clear filters
                </Link>
              </>
            ) : (
              <p>no projects here yet! add a cover image and a journal entry to yours and it will show up</p>
            )}
          </div>
        )
      )}
      {more && show < MAX_SHOWN && <ShowMore href={projectsHref({ q, type, sort, show: show + PROJECT_PAGE })} />}
      {(cards.length > 0 || picks.length > 0) && (
        <p className="text-center text-sm text-hc-muted">
          want your project here? add a cover image and write atleast one journal entry, thats it
        </p>
      )}
    </>
  );
}

async function journalsTab(show: number, viewerId: string | null) {
  const signedIn = viewerId !== null;
  const { entries, more, now } = await listExploreJournals(show, viewerId);
  return (
    <div className="mx-auto max-w-[45rem] space-y-6">
      <h2 className="sr-only">Journals</h2>
      {entries.length > 0 ? (
        <JournalFeed entries={entries} now={now} signedIn={signedIn} />
      ) : (
        <p className={emptyBox}>no journal entries yet, go write the first one!</p>
      )}
      {more && show < MAX_SHOWN && (
        <ShowMore href={`/explore?tab=journals&show=${Math.min(MAX_SHOWN, show + JOURNAL_PAGE)}`} />
      )}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className="flex h-10 items-center gap-6 border-b border-line">
        <div className="h-4 w-16 rounded-md bg-line" />
        <div className="h-4 w-16 rounded-md bg-line" />
      </div>
      <div className="space-y-3">
        <div className="h-10 max-w-md rounded-lg border border-line bg-white" />
        <div className="h-10 w-80 max-w-full rounded-md bg-line/60" />
      </div>
      <div className={grid}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-lg border border-line bg-white">
            <div className="aspect-video border-b border-line bg-mist" />
            <div className="space-y-3 px-4 py-3">
              <div className="h-5 w-3/4 rounded-md bg-line" />
              <div className="h-6 w-1/3 rounded-md bg-line/60" />
              <div className="h-10 rounded-md bg-line/60" />
              <div className="h-10 w-1/2 rounded-md bg-line/60" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
