// How far to trust a seller. Worked out from facts by this code, never by the AI.
// Pure, so it can be tested.

import type { TrustReason } from "./types";

type Kind = "official" | "specialist" | "retailer" | "marketplace";
export type KnownShop = { domain: string; name: string; kind: Kind };

const LIST: [domain: string, name: string, kind: Kind][] = [
  ["radiomasterrc.com", "RadioMaster", "official"],
  ["dji.com", "DJI", "official"],
  ["betafpv.com", "BETAFPV", "official"],
  ["bambulab.com", "Bambu Lab", "official"],
  ["polymaker.com", "Polymaker", "official"],
  ["flitetest.com", "Flite Test", "official"],
  ["pine64.com", "PINE64", "official"],
  ["lilygo.cc", "LilyGO", "official"],
  ["viflydrone.com", "VIFLY", "official"],
  ["skyrc.com", "SkyRC", "official"],
  ["caddxfpv.com", "CaddxFPV Walksnail", "official"],
  ["lego.com", "LEGO", "official"],
  ["arduino.cc", "Arduino", "official"],
  ["isdt.co", "iSDT", "official"],
  ["fnirsi.com", "FNIRSI", "official"],
  ["tomlov.com", "TOMLOV", "official"],
  ["speedybee.com", "SpeedyBee", "official"],
  ["corsair.com", "Corsair", "official"],
  ["fatshark.com", "Fat Shark", "official"],
  ["raspberrypi.com", "Raspberry Pi", "official"],
  ["sennheiser.com", "Sennheiser", "official"],
  ["sennheiser-hearing.com", "Sennheiser", "official"],
  ["apple.com", "Apple", "official"],
  ["msi.com", "MSI", "official"],
  ["kingston.com", "Kingston", "official"],
  ["lumenier.com", "Lumenier", "official"],
  ["ikea.com", "IKEA", "official"],
  ["adafruit.com", "Adafruit", "official"],
  ["steampowered.com", "Steam", "official"],
  ["prusa3d.com", "Prusa", "official"],
  ["creality.com", "Creality", "official"],
  ["elegoo.com", "Elegoo", "official"],
  ["sparkfun.com", "SparkFun", "official"],
  ["seeedstudio.com", "Seeed Studio", "official"],
  ["waveshare.com", "Waveshare", "official"],
  ["dfrobot.com", "DFRobot", "official"],
  ["getfpv.com", "GetFPV", "specialist"],
  ["racedayquads.com", "RaceDayQuads", "specialist"],
  ["pyrodrone.com", "Pyrodrone", "specialist"],
  ["rotorriot.com", "Rotor Riot", "specialist"],
  ["newbeedrone.com", "NewBeeDrone", "specialist"],
  ["unmannedtechshop.co.uk", "Unmanned Tech", "specialist"],
  ["drone-fpv-racer.com", "Drone FPV Racer", "specialist"],
  ["fpv24.com", "FPV24", "specialist"],
  ["n-factory.de", "n-factory", "specialist"],
  ["hobbyking.com", "HobbyKing", "specialist"],
  ["horizonhobby.com", "Horizon Hobby", "specialist"],
  ["towerhobbies.com", "Tower Hobbies", "specialist"],
  ["motionrc.com", "Motion RC", "specialist"],
  ["pimoroni.com", "Pimoroni", "specialist"],
  ["thepihut.com", "The Pi Hut", "specialist"],
  ["3djake.com", "3DJake", "specialist"],
  ["matterhackers.com", "MatterHackers", "specialist"],
  ["printedsolid.com", "Printed Solid", "specialist"],
  ["robu.in", "Robu", "specialist"],
  ["digikey.com", "DigiKey", "retailer"],
  ["mouser.com", "Mouser", "retailer"],
  ["microcenter.com", "Micro Center", "retailer"],
  ["bestbuy.com", "Best Buy", "retailer"],
  ["newegg.com", "Newegg", "retailer"],
  ["bhphotovideo.com", "B&H", "retailer"],
  ["walmart.com", "Walmart", "retailer"],
  ["target.com", "Target", "retailer"],
  ["sportys.com", "Sporty's", "retailer"],
  ["aliexpress.com", "AliExpress", "marketplace"],
  ["aliexpress.us", "AliExpress", "marketplace"],
  ["banggood.com", "Banggood", "marketplace"],
  ["daraz.pk", "Daraz", "marketplace"],
  ["flipkart.com", "Flipkart", "marketplace"],
  ["bricklink.com", "BrickLink", "marketplace"],
  ["etsy.com", "Etsy", "marketplace"],
  ..."com ca co.uk de fr it es nl se pl in co.jp com.au com.br com.mx ae sa sg com.tr eg com.be ie co.za"
    .split(" ")
    .map((end): [string, string, Kind] => [`amazon.${end}`, "Amazon", "marketplace"]),
  ..."com co.uk de com.au ca fr it es"
    .split(" ")
    .map((end): [string, string, Kind] => [`ebay.${end}`, "eBay", "marketplace"]),
];

const KNOWN: Record<Kind, { score: number; reason: (name: string) => string }> = {
  official: { score: 95, reason: (name) => `Official ${name} shop` },
  specialist: { score: 85, reason: () => "Well known hobby and electronics shop" },
  retailer: { score: 85, reason: () => "Well known big shop" },
  marketplace: { score: 65, reason: () => "Big, well known marketplace" },
};

const within = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

/** Only the domain itself or a subdomain of it, so "amazon.com.evil.shop" isn't Amazon. */
export function knownShop(host: string): KnownShop | null {
  const found = LIST.find(([domain]) => within(host, domain));
  return found ? { domain: found[0], name: found[1], kind: found[2] } : null;
}

/** Anyone can open a shop on these, so their age says nothing about the shop. */
const SHARED_HOSTS = [
  "myshopify.com",
  "wixsite.com",
  "blogspot.com",
  "wordpress.com",
  "weebly.com",
  "square.site",
  "webflow.io",
  "github.io",
  "vercel.app",
  "netlify.app",
  "pages.dev",
  "company.site",
];

export const onSharedHost = (host: string) => SHARED_HOSTS.some((d) => host.endsWith(`.${d}`));

/** The part someone registered: "shop.example.co.uk" gives "example.co.uk". */
export function siteDomain(host: string): string {
  if (onSharedHost(host)) return host;
  const parts = host.split(".");
  const twoPartEnding =
    parts.at(-1)?.length === 2 && ["co", "com", "net", "org", "ac", "gov", "edu"].includes(parts.at(-2) ?? "");
  return parts.slice(twoPartEnding ? -3 : -2).join(".");
}

/** Names that fakes like to borrow. Short ones only count as a whole word. */
const BRANDS = [
  "radiomaster",
  "betafpv",
  "bambulab",
  "polymaker",
  "speedybee",
  "fatshark",
  "raspberrypi",
  "sennheiser",
  "flitetest",
  "adafruit",
  "arduino",
  "corsair",
  "fnirsi",
  "tomlov",
  "getfpv",
  "racedayquads",
  "amazon",
  "aliexpress",
  "ebay",
  "apple",
  "lego",
  "ikea",
  "dji",
];

/** One letter added, dropped or changed. */
function oneOff(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const skipA = a.length >= b.length ? 1 : 0;
  const skipB = b.length >= a.length ? 1 : 0;
  return a.slice(i + skipA) === b.slice(i + skipB);
}

/** The brand an unknown domain is dressed up as, or null. */
export function lookalikeOf(host: string): string | null {
  if (knownShop(host)) return null;
  const words = host.split(/[.-]/);
  return (
    BRANDS.find((brand) =>
      words.some(
        (word) =>
          word === brand ||
          (brand.length >= 6 && (word.includes(brand) || oneOff(word, brand) || oneOff(word.replace(/0/g, "o"), brand))),
      ),
    ) ?? null
  );
}

export type Reviews = { rating: number; count: number; source: string };

const REVIEW_SITES = ["trustpilot.com", "sitejabber.com", "reviews.io", "reviews.co.uk", "resellerratings.com"];

/**
 * A rating and how many reviews it's from, read off a review site's page about
 * this domain. Anywhere else a shop could write its own, so nothing else counts.
 */
export function reviewsFrom(domain: string, results: { url: string; text: string }[]): Reviews | null {
  for (const { url, text } of results) {
    let page: URL;
    try {
      page = new URL(url);
    } catch {
      continue;
    }
    const source = REVIEW_SITES.find((site) => within(page.hostname, site));
    const about = page.pathname.toLowerCase().split("/");
    if (!source || !(about.includes(domain) || about.includes(`www.${domain}`))) continue;

    const rating =
      /\b([0-5](?:[.,]\d{1,2})?)\s*(?:\/\s*5\b|out of 5\b)/i.exec(text)?.[1] ??
      /trust ?score\D{0,10}?([0-5](?:[.,]\d{1,2})?)\b/i.exec(text)?.[1];
    const counts = [...text.matchAll(/\b(\d{1,3}(?:,\d{3})+|\d+)\s+(?:total\s+|customer\s+)?reviews\b/gi)].map((m) =>
      Number(m[1].replace(/,/g, "")),
    );
    const score = Number(rating?.replace(",", "."));
    if (rating && score <= 5 && counts.length > 0) {
      return { rating: score, count: Math.max(...counts), source };
    }
  }
  return null;
}

export type Facts = {
  host: string;
  /** Days since the domain was registered. Null if we couldn't find out, undefined if we didn't look. */
  ageDays?: number | null;
  /** Null if we found none we could check, undefined if we didn't look. */
  reviews?: Reviews | null;
  /** Its price is far under what the others ask. */
  farBelow: boolean;
};

/** Where an unknown seller starts, and the most it can ever reach. */
const UNKNOWN_START = 30;
const UNKNOWN_MAX = 75;

export function scoreSeller(facts: Facts): { score: number; reasons: TrustReason[] } {
  const shop = knownShop(facts.host);
  const reasons: TrustReason[] = [];
  let score = shop ? KNOWN[shop.kind].score : UNKNOWN_START;
  const add = (points: number, label: string) => {
    score += points;
    reasons.push({ label, good: points > 0 });
  };

  if (shop) {
    reasons.push({ label: KNOWN[shop.kind].reason(shop.name), good: true });
    if (shop.kind === "marketplace") reasons.push({ label: "Anyone can sell there, so check the seller", good: false });
    if (shop.kind === "marketplace" && facts.farBelow) add(-20, "Much cheaper than the others, which can mean a fake");
    return { score: clamp(score, 100), reasons };
  }

  reasons.push({ label: "Not a shop we know", good: false });
  const { ageDays, reviews } = facts;
  if (ageDays === undefined && reviews === undefined) {
    reasons.push({ label: "Didn't check its age or reviews", good: false });
  } else {
    if (onSharedHost(facts.host)) {
      reasons.push({ label: "On a shared shop host, so its age can't be checked", good: false });
    } else if (ageDays === null || ageDays === undefined) {
      reasons.push({ label: "Couldn't check how old this site is", good: false });
    } else if (ageDays < 365) {
      add(-20, "Site is less than a year old");
    } else {
      const years = Math.floor(ageDays / 365);
      add(years >= 5 ? 25 : years >= 2 ? 15 : 5, `Site is ${years} ${years === 1 ? "year" : "years"} old`);
    }

    if (!reviews) {
      reasons.push({ label: "Found no reviews we could check", good: false });
    } else {
      const label = `Rated ${reviews.rating} of 5 from ${reviews.count.toLocaleString("en-US")} reviews on ${reviews.source}`;
      if (reviews.rating < 3) add(-20, label);
      else if (reviews.rating >= 4 && reviews.count >= 50) add(25, label);
      else if (reviews.rating >= 4 && reviews.count >= 10) add(15, label);
      else reasons.push({ label, good: false });
    }
  }
  score = Math.min(score, UNKNOWN_MAX);

  const brand = lookalikeOf(facts.host);
  if (brand) add(-30, `Web address looks like it's copying ${brand}`);
  if (facts.farBelow) add(-20, "Much cheaper than the others, which can mean a scam");
  return { score: clamp(score, UNKNOWN_MAX), reasons };
}

const clamp = (score: number, max: number) => Math.min(Math.max(Math.round(score), 0), max);
