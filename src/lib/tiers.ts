// Single source of truth for grant and fuel maths. Anything that shows or
// stores money should go through these helpers.

export const TIERS = {
  1: {
    rate: 5,
    name: "Tier 1",
    blurb: "Beginner builds",
    examples: ["Foamboard glider", "Simple micro-flyer"],
  },
  2: {
    rate: 5.5,
    name: "Tier 2",
    blurb: "Intermediate builds",
    examples: ["Custom RC plane", "Sub-250 g quad", "Indoor blimp"],
  },
  3: {
    rate: 6,
    name: "Tier 3",
    blurb: "Advanced builds",
    examples: [
      "Custom flight controller PCB",
      "Autonomous or FPV system",
      "Complex propulsion",
    ],
  },
} as const;

export type Tier = keyof typeof TIERS;

/** The same for every tier. */
export const FUEL_PER_HOUR = 10;

export function isTier(value: unknown): value is Tier {
  return value === 1 || value === 2 || value === 3;
}

/** The most these hours can pay: hourly rate (USD) times hours, in whole cents. */
export function maxGrantCents(hours: number, tier: Tier): number {
  return Math.round(hours * TIERS[tier].rate * 100);
}

export type Grant = {
  /** What the hours could pay. */
  maxCents: number;
  /** What the maker gets: the project's cost, but never more than maxCents. */
  cents: number;
  /** Design hours the grant didn't use. They turn into fuel after Build Review. */
  unusedHours: number;
};

/** Submissions from before makers entered a cost have none, and get the maximum. */
export function grantFor(hours: number, tier: Tier, costCents?: number): Grant {
  const maxCents = maxGrantCents(hours, tier);
  const cents = Math.min(costCents ?? maxCents, maxCents);
  const unused = cents === maxCents ? 0 : hours - cents / rateCents(tier);
  return { maxCents, cents, unusedHours: Math.max(0, Math.round(unused * 100) / 100) };
}

/** Build hours and unused design hours are worth the same. */
export function fuelFor(hours: number): number {
  return Math.round(hours * FUEL_PER_HOUR);
}

/** "$1,250.50" or "1250.5" -> 125050. Null if it isn't an amount of money. */
export function parseUSDCents(value: string): number | null {
  const clean = value.trim().replace(/^\$\s*/, "").replace(/,(?=\d{3}(?:\D|$))/g, "");
  return /^\d{1,6}(\.\d{1,2})?$/.test(clean) ? Math.round(Number(clean) * 100) : null;
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** 5750 -> "$57.50" */
export function formatUSD(cents: number): string {
  return usd.format(cents / 100);
}

export function minutesToHours(minutes: number): number {
  return minutes / 60;
}

/** Narrows a stored tier. The DB check keeps it in range, so anything else is a bug. */
export function toTier(value: number): Tier {
  if (!isTier(value)) throw new Error(`Unknown tier: ${value}`);
  return value;
}

/** Hourly rate in whole cents: tier 1 -> 450. */
export function rateCents(tier: Tier): number {
  return Math.round(TIERS[tier].rate * 100);
}

/** "$4.50 / h" */
export function formatRate(tier: Tier): string {
  return `${formatUSD(rateCents(tier))} / h`;
}

/**
 * Like formatHours but keeps two decimals, so equations add up for
 * quarter-hour entries: 11.25 -> "11.25 h".
 */
export function formatHoursExact(hours: number): string {
  return `${Math.round(hours * 100) / 100} h`;
}

/** formatHours(11.5) or formatHours(690, "minutes") -> "11.5 h", and 1200 -> "1,200 h". Drops a trailing ".0". */
export function formatHours(
  value: number,
  unit: "hours" | "minutes" = "hours",
): string {
  const hours = unit === "minutes" ? minutesToHours(value) : value;
  return `${(Math.round(hours * 10) / 10).toLocaleString("en-US")} h`;
}
