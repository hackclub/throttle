import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import SkyPlane from "@/components/SkyPlane";
import { ShowcaseVideo } from "@/components/ShowcaseVideo";
import { buttonClass } from "@/components/ui/Button";
import { FuelIcon } from "@/components/ui/Fuel";
import { Icon } from "@/components/ui/Icon";
import { TierPill } from "@/components/ui/Pill";
import { SHOWCASE, creditLine, type ShowcaseItem } from "@/lib/showcase";
import { TIERS, formatRate, type Tier } from "@/lib/tiers";

// Static clouds; only the biplane moves across the sky.
// Clouds drift left to right, each at its own pace. The negative delay spreads
// them across the sky on first paint instead of all starting off-screen.
const clouds = [
  { src: "/art/cloud-a.webp", top: "6%", size: 200, dur: 75, delay: -10 },
  { src: "/art/cloud-b.webp", top: "20%", size: 110, dur: 60, delay: -45 },
  { src: "/art/cloud-b.webp", top: "62%", size: 240, dur: 95, delay: -70 },
  { src: "/art/cloud-a.webp", top: "78%", size: 150, dur: 80, delay: -20 },
  { src: "/art/cloud-a.webp", top: "88%", size: 120, dur: 55, delay: -30 },
];

// Two-digit numbers, like entries in a flight log.
const pad = (n: number) => String(n).padStart(2, "0");

const steps: { title: string; art: string; body: ReactNode }[] = [
  {
    title: "Journal the Design",
    art: "/art/journal-the-design.png",
    body: "Start designing your project, after every session log the work you did!",
  },
  {
    title: "Get parts",
    art: "/art/get-parts.png",
    body: "Submit the design. After your project is approved you will get funds to buy the parts for your projects. It's completely free!!!",
  },
  {
    title: "Build it and fly it",
    art: "/art/build-and-fly.png",
    body: (
      <>
        After you get the parts, you journal the actual building of your project, record a video of your project flying and your build hours will turn into <FuelIcon className="mx-0.5" />{" "}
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
    a: "Nope. We will have guides soon and you can follow them to make your first aviation project!! also you can ask in #throttle whenever you get stuck on something.",
  },
  {
    q: "Who can participate?",
    a: "Any teenagers aged 13-18 anywhere can participate in Throttle. You need to be under 19 when you submit.",
  },
  {
    q: "Is this really free?",
    a: "Yes! The program is 100% free. We'll fund your projects.",
  },
  {
    q: "What kind of projects can I build?",
    a: "Anything that can fly! As long as you're learning and building, it counts.",
  },
  {
    q: "How much funds can I get for my project?",
    a: "There's no limit!  It comes down to your approved design hours and your tier, for example 20 hours at Tier 2 is up to $110. If your project costs less, the rest of your hours turn into fuel for the shop.",
  },
  {
    q: "How do I get funding for my project?",
    a: "Create a BOM (bill of materials) with the parts you need, log your design hours, and submit your project. If approved, you'll get a grant card to buy them, no need to pay upfront!",
  },
  {
    q: "Who picks my tier?",
    a: "You do, when you create your aircraft. If it doesn't match the build, a reviewer can move it up or down at Design Review.",
  },
  {
    q: "Can I use my own parts I already own for a project?",
    a: "Yes! You can use parts you already have. Include it in your BOM at its actual price and leave a note. Your grant covers what you still need to buy.",
  },
  {
    q: "Can I make a project based on an open-source design?",
    a: "You can use open-source designs as inspiration, but your project must be unique. Add your own twist, change parts, add features, or improve the design.",
  },
  {
    q: "Can I use AI in my project? Are there limits?",
    a: "You can use AI, but you're expected to build most of it yourself, AI helps with ideas or editing, not doing the whole project. AI-generated content (graphics, images, writing) is not allowed in the project itself, and that includes your journal.",
  },
  {
    q: "What do I need to ship?",
    a: "You need to ship an open source aviation project, this means that anyone should be able to recreate your project by the help of your readme and github repo! Make sure to have all the necessary files such as .step for your CAD, A BOM.csv, etc.",
  },
  {
    q: "How long do reviews take?",
    a: "We aim for under a week, but our reviewers are volunteers, so there's no guarantee. If you've been waiting longer than 2 weeks, let us know in #throttle in case there's a bug.",
  },
  {
    q: "Can I submit to another program too?",
    a: "No. A project can only get funded once, so no double-dipping across Hack Club programs.",
  },
  {
    q: "I have more questions!",
    a: "Ask us in #throttle on the Hack Club Slack!",
  },
];

const navLink =
  "font-bold text-hc-dark underline-offset-4 hover:underline";

const textLink = "text-hc-blue-dark underline underline-offset-2 transition-colors hover:text-hc-dark";

export default function Home() {
  return (
    <>
      <main className="blueprint overflow-x-clip">
        <div className="sky relative flex min-h-svh flex-col overflow-hidden">
          {/* Official Hack Club flag banner (hackclub.com/brand) */}
          <a href="https://hackclub.com/" className="absolute left-2.5 top-0 z-20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="https://assets.hackclub.com/flag-orpheus-top.svg" alt="Hack Club" className="w-36 sm:w-56" />
          </a>

          <nav aria-label="Main" className="absolute right-4 top-4 z-20 flex items-center gap-5 sm:right-6 sm:top-5 sm:gap-6">
            {/* Hidden on phones, where the flag needs the space. */}
            <Link href="/explore" className={`${navLink} max-sm:hidden`}>
              Explore
            </Link>
            <Link href="/docs" className={`${navLink} max-sm:hidden`}>
              Docs
            </Link>
            <Link href="/guides" className={`${navLink} max-sm:hidden`}>
              Guides
            </Link>
            <Link href="/shop" className={navLink}>
              Shop
            </Link>
            <Link href="/signin" className={navLink}>
              Sign in
            </Link>
          </nav>

          {/* Clouds */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {clouds.map((c, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={i}
                src={c.src}
                alt=""
                className="cloud absolute left-0"
                style={{ top: c.top, width: c.size, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}
              />
            ))}
          </div>

          {/* Plane */}
          <SkyPlane />

          {/* Centre */}
          <section className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 pb-16 pt-40 text-center sm:pt-44">
            <h1 className="text-7xl font-bold leading-[0.9] tracking-[-0.03em] red-shadow-lg text-white sm:text-[9rem]">
              Throttle
            </h1>
            <p className="mt-5 text-2xl font-bold leading-tight text-hc-dark sm:text-3xl">
              Build anything that can fly. <span className="text-cherry">We fund it.</span>
            </p>
            <p className="mt-2 text-lg text-hc-dark/85">
              A Hack Club You Ship, We Ship program for teens aged 13 to 18
            </p>

            <Link
              href="/signin"
              className="mt-10 rounded-lg bg-hc-red px-7 py-3.5 text-lg font-bold text-white transition-[background-color,transform] hover:bg-cherry active:scale-[0.98]"
            >
              Start your aircraft
            </Link>
          </section>

          {/* Hack Club needs the sponsor's name visible here without scrolling. */}
          <p className="relative z-10 px-4 pb-5 text-center text-sm text-hc-dark/70">
            Sponsored by <span className="font-bold">Johnny</span>
            <br />
            Questions? Ask in{" "}
            <a href="https://hackclub.com/slack" className="font-bold underline">
              #throttle
            </a>{" "}
            on the Hack Club Slack.
          </p>
        </div>

        <div className="sky-fade h-28" aria-hidden="true" />

        <div className="mx-auto max-w-4xl divide-y divide-line px-4 text-[17px] leading-[1.65] sm:px-6">
          <Section
            id="how-it-works"
            title={
              <>
                From sketch to first flight
              </>
            }
          >
            <ol className="grid gap-8 md:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.title}>
                  <div className="relative mb-4 h-40 rounded-lg bg-hc-blue-dark/30 sm:h-44">
                    <Image
                      src={s.art}
                      alt=""
                      fill
                      sizes="(min-width: 896px) 262px, (min-width: 768px) 30vw, 100vw"
                      className="object-contain p-2"
                    />
                  </div>
                  <div className="border-t-2 border-hc-dark pt-4">
                    <span className="font-mono text-4xl leading-none text-hc-muted tabular-nums">{pad(i + 1)}</span>
                    <h3 className="mt-4 text-lg font-bold text-hc-dark">{s.title}</h3>
                    <p className="mt-1 text-hc-dark/80">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          <Section
            id="built"
            title={
              <>
                Projects built by teens like you!
              </>
            }
          >
            <p className="mb-8 max-w-[68ch] text-hc-dark/80">
              These are some projects which hackclubbers built and flew in the sky :3
            </p>
            <ul className="grid gap-6 md:grid-cols-3">
              {SHOWCASE.map((item) => (
                <ShowcaseCard key={item.title} item={item} />
              ))}
            </ul>
            <p className="mt-8 text-hc-dark/80">
              Built something that could fly? Post it in{" "}
              <a href="https://hackclub.com/slack" className={textLink}>
                #throttle
              </a>{" "}
              on Slack and it could end up here.
            </p>
          </Section>

          <Section
            id="what-counts"
            title={
              <>
                What can you make? 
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
              <span className="font-bold text-hc-dark/80"
              >What doesn&apos;t count:</span> ready-to-fly
              kits you didn&apos;t design, weapons or payload drops, anything illegal! 
              ( You can assemble the parts, but it must show your efforts, thinking and work towards the project ) 
            </p>
          </Section>

          <Section
            id="funding"
            title={
              <>
                Tiers and What does it mean for you? 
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
              You get funds based on the number of hours you sepnt on the project and the project tier! Complex project gets paid more than a beginner one
              Your grant covers what your project costs, up to your approved design hours times your tier rate. It comes as an HCB card
              which you can spend on parts. Build hours, and design hours your grant doesn&apos;t use, earn 10{" "}
              <FuelIcon className="mx-0.5" /> fuel an hour for the shop, no matter the tier.
            </p>
          </Section>

          <Section
            id="safety"
            title={
              <>
                Who can join, and how to fly
              </>
            }
          >
            <div className="grid gap-10 md:grid-cols-2">
              <div>
                <h3 className="text-lg font-bold text-hc-dark">Who can join</h3>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-hc-dark/80 marker:text-hc-dark/50">
                  <li>Teens aged 13 to 18, anywhere in the world. You need to be under 19 when you submit.</li>
                  <li>Your own work only: no AI-generated journal entries or images.</li>
                </ul>
              </div>
              <div>
                <h3 className="text-lg font-bold text-hc-dark">Safety Tips </h3>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-hc-dark/80 marker:text-hc-dark/50">
                  <li>Keep LiPos in a LiPo bag and never charge them unattended.</li>
                  <li>Take the props off whenever you work on it with the battery plugged in.</li>
                  <li>Follow your local airspace rules and register if you need to.</li>
                 
                </ul>
              </div>
            </div>
          </Section>

          <Section id="faq" title="Questions">
            <div className="divide-y divide-line border-y border-line">
              {faqs.map((f, i) => (
                <details key={f.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-baseline gap-4 font-bold text-hc-dark [&::-webkit-details-marker]:hidden">
                    <span className="w-6 shrink-0 font-mono text-sm font-normal text-hc-muted tabular-nums">{pad(i + 1)}</span>
                    <span className="flex-1">{f.q}</span>
                    <Icon
                      name="plus"
                      size={18}
                      className="shrink-0 self-center text-hc-muted transition-transform group-open:rotate-45"
                    />
                  </summary>
                  <p className="mt-2 max-w-[68ch] pl-10 text-hc-dark/80">{f.a}</p>
                </details>
              ))}
            </div>
            <p className="mt-6 text-[15px] text-hc-muted">
              More in the{" "}
              <Link href="/docs" className={textLink}>
                docs
              </Link>
              .
            </p>
          </Section>
        </div>
      </main>

      <footer className="bg-hc-dark text-white/70">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
          <p>
            Program run by <span className="font-bold text-white">Shadow</span>.
            <br />
            Program sponsored by <span className="font-bold text-white">Johnny</span>.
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
            <li>
              <a href="https://forms.hackclub.com/bounty" className="transition-colors hover:text-white">
                Fulfillment bounty
              </a>
            </li>
            <li>
              <a href="https://hackclub.com/privacy-and-terms" className="transition-colors hover:text-white">
                Terms &amp; Privacy
              </a>
            </li>
            <li>
              <a href="https://security.hackclub.com" className="transition-colors hover:text-white">
                Security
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

function Section({ id, title, children }: { id: string; title: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="py-16 sm:py-20">
      <h2 id={`${id}-title`} className="text-3xl font-bold tracking-tight text-hc-dark">
        {title}
      </h2>
      <div className="mt-8">{children}</div>
    </section>
  );
}

/** One build in the "Built by teens" grid. The builder credit is always visible. */
function ShowcaseCard({ item }: { item: ShowcaseItem }) {
  const credit = creditLine(item);
  return (
    <li className="flex flex-col rounded-lg border border-line bg-white p-4">
      <div className="relative aspect-video overflow-hidden rounded-sm bg-mist">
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
        <p className="text-[15px] font-bold text-hc-dark">{credit}</p>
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
