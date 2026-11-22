import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import SkyPlane from "@/components/SkyPlane";
import { ShowcaseVideo } from "@/components/ShowcaseVideo";
import { ArtSlot } from "@/components/ui/ArtSlot";
import { buttonClass } from "@/components/ui/Button";
import { FuelIcon } from "@/components/ui/Fuel";
import { Icon } from "@/components/ui/Icon";
import { TierPill } from "@/components/ui/Pill";
import { Squiggle } from "@/components/ui/Squiggle";
import { cx } from "@/components/ui/cx";
import { SHOWCASE, creditLine, type ShowcaseItem } from "@/lib/showcase";
import { TIERS, formatRate, type Tier } from "@/lib/tiers";

// Static clouds; only the biplane moves across the sky.
const clouds = [
  { top: "5%", left: "8%", size: 180 },
  { top: "18%", left: "72%", size: 90 },
  { top: "66%", left: "4%", size: 220 },
  { top: "80%", left: "78%", size: 140 },
  { top: "88%", left: "40%", size: 110 },
];

// Alternating slight tilt for the step art and showcase media.
const tilt = (i: number) => (i % 2 === 0 ? "-rotate-[1.5deg]" : "rotate-[1.5deg]");

const steps: { art: string; title: string; body: ReactNode }[] = [
  {
    art: "step-design.svg",
    title: "1. Design and log",
    body: "Sketch it, CAD it, pick the parts. After every session, write down what you did and what went wrong, with a photo.",
  },
  {
    art: "step-funded.svg",
    title: "2. Get funded",
    body: "Submit the design. If the reviewer likes your hours, they turn into an HCB grant and you go shopping for motors and props.",
  },
  {
    art: "step-fly.svg",
    title: "3. Build it and fly it",
    body: (
      <>
        Build it, crash it, fix it, then film one good flight. Your build hours turn into <FuelIcon className="mx-0.5" />{" "}
        fuel for the shop.
      </>
    ),
  },
];

const flyers: { name: string; note: string }[] = [
  { name: "Drones", note: "quads, hexes, FPV, VTOL" },
  { name: "RC planes", note: "foamies, warbirds, flying wings" },
  { name: "Gliders", note: "hand-launch, slope, sailplanes" },
  { name: "Helicopters", note: "coaxial, single rotor, autogyros" },
  { name: "Rockets", note: "low-power, certified motors" },
  { name: "Blimps", note: "indoor airships, balloons" },
  { name: "Ornithopters", note: "flapping-wing flyers" },
  { name: "Something new", note: "anything else that leaves the ground" },
];

const tiers: Tier[] = [1, 2, 3];

const faqs: { q: string; a: string }[] = [
  {
    q: "Do I need experience?",
    a: "Nope. Plenty of people start with a foamboard glider and a hot glue gun. Pick Tier 1, log what you learn, and ask in #throttle when you get stuck.",
  },
  {
    q: "How much can I get?",
    a: "There's no cap. It comes down to your approved design hours and your tier: 20 hours at Tier 2 is $110.",
  },
  {
    q: "Who picks my tier?",
    a: "You do, when you create your aircraft. If it doesn't match the build, a reviewer can move it up or down at Design Review.",
  },
  {
    q: "What do I need to ship?",
    a: "A public repo with a bom.csv in the root, a journal of your hours, and a video of the maiden flight.",
  },
  {
    q: "What if it crashes?",
    a: "You'll break props. Everyone does. Fix it and log the repair. You only need one good flight on video.",
  },
  {
    q: "Can I submit to another program too?",
    a: "No. A project can only get funded once, so no double-dipping across Hack Club programs.",
  },
];

const navLink =
  "font-bold text-white [text-shadow:0_1px_4px_rgba(23,23,29,0.35)] transition-opacity hover:opacity-80";

const textLink = "text-cherry underline underline-offset-2 transition-colors hover:text-hc-red";

export default function Home() {
  return (
    <>
      {/* The sky and its fade are opaque, so the grid only shows under the sections. */}
      <main className="blueprint overflow-x-clip">
        <div className="sky relative flex min-h-svh flex-col overflow-hidden">
          {/* Official Hack Club flag banner (hackclub.com/brand) */}
          <a href="https://hackclub.com/" className="absolute left-2.5 top-0 z-20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="https://assets.hackclub.com/flag-orpheus-top.svg" alt="Hack Club" className="w-36 sm:w-56" />
          </a>

          <nav aria-label="Main" className="absolute right-4 top-4 z-20 flex items-center gap-5 sm:right-6 sm:top-5 sm:gap-6">
            <Link href="/docs" className={navLink}>
              Docs
            </Link>
            <Link href="/signin" className={navLink}>
              Sign in
            </Link>
          </nav>

          {/* Clouds */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {clouds.map((c, i) => (
              <svg
                key={i}
                viewBox="0 0 120 50"
                className="absolute opacity-90"
                style={{ top: c.top, left: c.left, width: c.size }}
              >
                <path d="M20 45h80a15 15 0 0 0 0-30 22 22 0 0 0-40-6 16 16 0 0 0-28 8A14 14 0 0 0 20 45Z" fill="#fff" />
              </svg>
            ))}
          </div>

          {/* Plane */}
          <SkyPlane />

          {/* Centre */}
          <section className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 pb-16 pt-40 text-center sm:pt-44">
            <h1 className="text-7xl font-bold leading-[0.9] tracking-[-0.03em] text-white [text-shadow:0_4px_0_rgba(236,55,80,0.55)] sm:text-[9rem]">
              Throttle
            </h1>
            <p className="mt-5 text-2xl font-bold leading-tight text-white [text-shadow:0_2px_6px_rgba(23,23,29,0.35)] sm:text-3xl">
              Build anything that can fly. <span className="text-hc-yellow">We fund it.</span>
            </p>
            <p className="mt-2 text-lg text-white/90 [text-shadow:0_1px_4px_rgba(23,23,29,0.35)]">
              A Hack Club You Ship, We Ship program for teens aged 13 to 18
            </p>

            <div className="mt-10 flex flex-col items-center gap-3">
              <Link
                href="/signin"
                className="rounded-xl bg-hc-red px-7 py-3.5 text-lg font-bold text-white shadow-md transition-[background-color,transform] hover:bg-hc-red/90 active:scale-[0.98]"
              >
                Get started
              </Link>
              <Link
                href="/docs"
                className="text-white/80 underline underline-offset-4 transition-colors [text-shadow:0_1px_4px_rgba(23,23,29,0.35)] hover:text-white"
              >
                or read the docs
              </Link>
            </div>
          </section>

          <p className="relative z-10 px-4 pb-5 text-center text-sm text-hc-dark/70">
            Questions? Ask in{" "}
            <a href="https://hackclub.com/slack" className="font-bold underline">
              #throttle
            </a>{" "}
            on the Hack Club Slack.
          </p>
        </div>

        {/* The sky's last colour fades into the page */}
        <div className="h-24 bg-linear-to-b from-[#bfe9f7] to-paper" aria-hidden="true" />

        <div className="mx-auto max-w-4xl divide-y divide-line px-4 text-[17px] leading-[1.65] sm:px-6">
          <Section
            id="how-it-works"
            eyebrow="How it works"
            title={
              <>
                From sketch to first <Squiggle>flight</Squiggle>
              </>
            }
          >
            <ol className="grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((s, i) => (
                <li key={s.art}>
                  <ArtSlot name={s.art} ratio="4/3" className={tilt(i)} />
                  <h3 className="mt-4 text-lg font-bold text-hc-dark">{s.title}</h3>
                  <p className="mt-1 text-hc-dark/80">{s.body}</p>
                </li>
              ))}
            </ol>
          </Section>

          <Section
            id="built"
            eyebrow="Real builds"
            title={
              <>
                Built by teens, and it <Squiggle>flies</Squiggle>
              </>
            }
          >
            <p className="mb-8 max-w-[68ch] text-hc-dark/80">
              All three are teen builds, and all three flew.
            </p>
            <ul className="grid gap-6 md:grid-cols-3">
              {SHOWCASE.map((item, i) => (
                <ShowcaseCard key={item.title} item={item} tilt={tilt(i)} />
              ))}
            </ul>
            <p className="mt-8 text-hc-dark/80">
              Got something in the air? Post it in{" "}
              <a href="https://hackclub.com/slack" className={textLink}>
                #throttle
              </a>{" "}
              on Slack and it could end up here.
            </p>
          </Section>

          <Section
            id="what-counts"
            eyebrow="What counts"
            title={
              <>
                If it flies, it <Squiggle>counts</Squiggle>
              </>
            }
          >
            <ul className="grid gap-x-10 gap-y-2 md:grid-cols-2">
              {flyers.map((f) => (
                <li key={f.name} className="flex items-baseline gap-3 text-hc-dark/80">
                  <span aria-hidden className="size-1.5 shrink-0 -translate-y-0.5 bg-hc-red" />
                  <span>
                    <span className="font-bold text-hc-dark">{f.name}:</span> {f.note}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-6 max-w-[68ch] text-[15px] text-hc-muted">
              <span className="font-bold text-hc-dark/80">What doesn&apos;t count:</span> ready-to-fly
              kits you didn&apos;t design, weapons or payload drops, anything that carries a person, and
              high-power rockets.
            </p>
          </Section>

          <Section
            id="funding"
            eyebrow="Funding"
            title={
              <>
                Funded by the hour, with no <Squiggle>cap</Squiggle>
              </>
            }
          >
            <ul className="divide-y divide-line border-y border-line">
              {tiers.map((t) => {
                const tier = TIERS[t];
                return (
                  <li
                    key={t}
                    className="grid grid-cols-[72px_minmax(0,1fr)] items-center gap-x-6 gap-y-2 py-5 sm:grid-cols-[72px_minmax(0,1fr)_auto]"
                  >
                    <TierPill tier={t} className="justify-self-start" />
                    <div>
                      <p className="font-bold text-hc-dark">{tier.blurb}</p>
                      <p className="text-[15px] text-hc-muted">{tier.examples.join(", ")}</p>
                    </div>
                    <p className="col-start-2 font-mono text-2xl font-bold tabular-nums text-hc-dark sm:col-start-auto sm:text-right sm:text-3xl">
                      {formatRate(t)}
                    </p>
                  </li>
                );
              })}
            </ul>
            <p className="mt-6 max-w-[68ch] text-hc-dark/80">
              Your grant is your approved design hours times your tier rate. It comes as an HCB card
              you spend on parts. Build hours earn <FuelIcon className="mx-0.5" /> fuel for the shop
              instead.
            </p>
          </Section>

          <Section
            id="safety"
            eyebrow="Safety"
            title={
              <>
                Who can join, and how to <Squiggle>fly</Squiggle>
              </>
            }
          >
            <div className="grid gap-10 md:grid-cols-2">
              <div>
                <h3 className="text-lg font-bold text-hc-dark">Who can join</h3>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-hc-dark/80 marker:text-hc-red">
                  <li>Teens aged 13 to 18, anywhere in the world. You need to be under 19 when you submit.</li>
                  <li>One Hack Club account per person.</li>
                  <li>Your own work only: no AI-generated journal entries or images.</li>
                </ul>
              </div>
              <div>
                <h3 className="text-lg font-bold text-hc-dark">Flying rules</h3>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-hc-dark/80 marker:text-hc-red">
                  <li>Keep LiPos in a LiPo bag and never charge them unattended.</li>
                  <li>Take the props off whenever you work on it with the battery plugged in.</li>
                  <li>Follow your local airspace rules and register if you need to.</li>
                  <li>Never fly over people, roads or airports.</li>
                </ul>
              </div>
            </div>
          </Section>

          <Section id="faq" eyebrow="FAQ" title={<Squiggle>Questions</Squiggle>}>
            <div className="divide-y divide-line border-y border-line">
              {faqs.map((f) => (
                <details key={f.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold text-hc-dark [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <Icon
                      name="plus"
                      size={18}
                      className="shrink-0 text-hc-muted transition-transform group-open:rotate-45"
                    />
                  </summary>
                  <p className="mt-2 max-w-[68ch] text-hc-dark/80">{f.a}</p>
                </details>
              ))}
            </div>
            <p className="mt-6 text-[15px] text-hc-muted">
              More in the{" "}
              <Link href="/docs/faq" className={textLink}>
                full FAQ
              </Link>
              .
            </p>
          </Section>
        </div>
      </main>

      <footer className="bg-hc-dark text-white/70">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
          <p>
            <span className="font-bold text-white">Throttle</span> is run by Hack Club.
          </p>
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <li>
              <Link href="/docs" className="transition-colors hover:text-white">
                Docs
              </Link>
            </li>
            <li>
              <a href="https://hackclub.com/slack" className="transition-colors hover:text-white">
                #throttle on Slack
              </a>
            </li>
            <li>
              <a href="https://hackclub.com/conduct" className="transition-colors hover:text-white">
                Code of conduct
              </a>
            </li>
            <li>
              <a href="https://hackclub.com" className="transition-colors hover:text-white">
                Hack Club
              </a>
            </li>
          </ul>
          <p className="mt-6 text-xs text-white/50">
            Hack Club is a 501(c)(3) nonprofit (EIN: 81-2908499).
          </p>
        </div>
      </footer>
    </>
  );
}

function Section({
  id,
  eyebrow,
  title,
  children,
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="py-16 sm:py-20">
      <p className="text-sm font-bold text-cherry">{eyebrow}</p>
      <h2 id={`${id}-title`} className="mt-2 text-3xl font-bold tracking-tight text-hc-dark">
        {title}
      </h2>
      <div className="mt-8">{children}</div>
    </section>
  );
}

/** One build in the "Built by teens" grid. The builder credit is always visible. */
function ShowcaseCard({ item, tilt }: { item: ShowcaseItem; tilt: string }) {
  const credit = creditLine(item);
  return (
    <li className="flex flex-col rounded-lg border border-line bg-white p-4">
      <div className={cx("relative aspect-video overflow-hidden rounded-md bg-mist", tilt)}>
        {item.media.kind === "video" ? (
          <ShowcaseVideo
            src={item.media.src}
            poster={item.media.poster}
            label={`${item.title} by ${item.builder}, flight video`}
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <Image
            src={item.media.src}
            alt={`${item.media.alt}, by ${item.builder}`}
            fill
            sizes="(min-width: 768px) 280px, 100vw"
            className="object-cover"
          />
        )}
      </div>

      <h3 className="mt-4 text-lg font-bold text-hc-dark">{item.title}</h3>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-[15px] font-bold text-cherry">{credit}</p>
        {item.link && (
          <a href={item.link.href} className={buttonClass({ variant: "secondary", size: "sm" })}>
            {item.link.label}
            <span className="sr-only">
              {" "}
              for {item.title}, {credit.charAt(0).toLowerCase() + credit.slice(1)}
            </span>
          </a>
        )}
      </div>
      <p className="mt-2 text-hc-dark/80">{item.blurb}</p>

      {item.extraImage && (
        <figure className="mt-4 flex items-center gap-3 border-t border-line pt-4">
          <div className="relative size-16 shrink-0 overflow-hidden rounded-md border border-line">
            <Image
              src={item.extraImage.src}
              alt={`${item.extraImage.alt}, by ${item.builder}`}
              fill
              sizes="64px"
              className="object-cover"
            />
          </div>
          <figcaption className="text-sm leading-snug text-hc-muted">{item.extraImage.caption}</figcaption>
        </figure>
      )}
    </li>
  );
}

/** Hand-drawn underline under the highlighted word of a landing-page section heading. */
