import { formatDate } from "@/lib/format";
import { lapseMinutes, lapseUrl, type EntryWithLapses } from "@/lib/lapse-time";
import { formatHoursExact, minutesToHours } from "@/lib/tiers";

// What reviewers write about a submission's hours, and the same thing laid out
// for the Airtable table. Shared by the decision panel and the review history.

type Kind = "design" | "flight";

export type JournalFacts = {
  url: string;
  entries: number;
  photos: number;
  /** Null when there are no entries. */
  first: Date | null;
  last: Date | null;
  hours: number;
  /** The part of `hours` that was recorded with Lapse. */
  lapseHours: number;
  lapseUrls: string[];
};

/** Takes only the entries the submission claims hours for. */
export function journalFacts(entries: EntryWithLapses[], url: string): JournalFacts {
  const times = entries.map((e) => e.createdAt.getTime());
  const lapses = entries.flatMap((e) => e.lapses);
  return {
    url,
    entries: entries.length,
    photos: entries.reduce((sum, e) => sum + e.photos.length, 0),
    first: times.length ? new Date(Math.min(...times)) : null,
    last: times.length ? new Date(Math.max(...times)) : null,
    hours: minutesToHours(entries.reduce((sum, e) => sum + e.minutes, 0)),
    lapseHours: minutesToHours(entries.reduce((sum, e) => sum + lapseMinutes(e.lapses), 0)),
    lapseUrls: [...new Set(lapses.map((l) => lapseUrl(l.id)))],
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "4 design entries, Dec 3, 2026 to Dec 12, 2026, with 9 photos" */
export function journalSummary(kind: Kind, facts: JournalFacts): string {
  const phase = kind === "design" ? "design" : "build";
  const parts = [plural(facts.entries, `${phase} entry`, `${phase} entries`)];
  if (facts.first && facts.last) {
    const [from, to] = [formatDate(facts.first), formatDate(facts.last)];
    parts.push(from === to ? from : `${from} to ${to}`);
  }
  return `${parts.join(", ")}, with ${plural(facts.photos, "photo", "photos")}`;
}

// ---- Warnings ---------------------------------------------------------------

// Said on their own, these don't tell a spot-checker what was looked at.
const VAGUE = [
  /\blooks? (?:good|fine|ok(?:ay)?|right|solid|legit|reasonable)\b/i,
  /\bseems? (?:good|fine|ok(?:ay)?|right|legit|reasonable|believable)\b/i,
  /\b(?:checks? out|lgtm|all good|good (?:job|work|project)|nice (?:job|work|project))\b/i,
  /\b(?:time|hours) (?:is|are) (?:justified|fine|valid|reasonable|believable)\b/i,
  /\breasonable (?:time|hours|amount)\b/i,
];

export function vagueWarning(text: string): string | null {
  const phrase = VAGUE.map((re) => re.exec(text)?.[0]).find(Boolean);
  return phrase
    ? `"${phrase}" doesn't say what you checked. Name the entries, commits or photos that show it.`
    : null;
}

/** Same number once both are rounded the way hours are saved. */
export const sameHours = (a: number, b: number) => Math.abs(a - b) < 0.01;

/** Approving every hour the maker wrote down is what gets checked hardest. */
export function fullHoursWarning(claimed: number, approved: number, lapseHours: number): string | null {
  const selfReported = claimed - lapseHours;
  if (selfReported < 0.01 || (approved < claimed && !sameHours(approved, claimed))) return null;
  return `You're approving every hour they logged, and ${formatHoursExact(selfReported)} of it wasn't recorded with Lapse. Lower the hours if you have doubts. If not, explain exactly why they're right.`;
}

// ---- Airtable ---------------------------------------------------------------

export type AirtableField = { name: string; value: string };

type ApprovedReview = {
  kind: Kind;
  hoursSubmitted: number;
  hoursOverride: number | null;
  justification: string;
  technicalFeatures: string | null;
  hoursChangeReason: string | null;
  createdAt: Date;
};

/**
 * An approved review as the fields of the "YSWS Project Submission" table, in
 * its order and with its names. Empty ones are left out.
 */
export function airtableFields(
  review: ApprovedReview,
  facts: JournalFacts,
  /** For a build: the design review that was approved before it. */
  design: { hours: number; approvedAt: Date } | null,
  /** Only staff can open it. It's also how lib/airtable.ts finds a row it already made. */
  reviewUrl: string,
): AirtableField[] {
  const claimed = review.hoursSubmitted;
  const approved = review.hoursOverride ?? claimed;
  const changed = !sameHours(approved, claimed);
  const phase = review.kind === "design" ? "design" : "build";

  const tracking = [
    `The maker logged their time in a journal on Throttle: ${journalSummary(review.kind, facts)}.`,
    facts.lapseHours > 0
      ? `${formatHoursExact(facts.lapseHours)} of it was recorded with Lapse. The rest is self-reported.`
      : "The hours are self-reported.",
    `Claimed: ${formatHoursExact(claimed)}. Approved: ${formatHoursExact(approved)}.`,
    `\nWhy these hours are believable: ${review.justification}`,
  ];

  // Links go last on their line with nothing after them, so they stay clickable.
  const extra = [
    `The journal for this project can be found here: ${facts.url}`,
    `The review, which only Throttle staff can open: ${reviewUrl}`,
  ];
  let duplicate = "";
  if (review.kind === "flight" && design) {
    extra.unshift(
      `This is an update to a project previously submitted to Throttle. Its design was approved for ${formatHoursExact(design.hours)} on ${formatDate(design.approvedAt)}. This update is the finished build, and only the ${formatHoursExact(approved)} of new build work is counted here.`,
    );
    duplicate = `The design and the finished build of an aircraft are submitted to Throttle separately, and both use the same repo. The design was approved for ${formatHoursExact(design.hours)} on ${formatDate(design.approvedAt)}. This is the build, and none of those hours are counted again.`;
  }

  return [
    { name: "Optional - Override Hours Spent", value: String(Math.round(approved * 100) / 100) },
    { name: "Justification - Lapse Links, comma-separated", value: facts.lapseUrls.join(", ") },
    { name: "Justification - Specific Technical Features", value: review.technicalFeatures ?? "" },
    {
      name: "Justification - Deflation Justification",
      value: changed
        ? `${approved < claimed ? "Deflated" : "Raised"} from ${formatHoursExact(claimed)} to ${formatHoursExact(approved)} of ${phase} work.${review.hoursChangeReason ? ` ${review.hoursChangeReason}` : ""}`
        : "",
    },
    { name: "Justification - Alternate Tracking Method", value: tracking.join(" ").replace(" \n", "\n") },
    { name: "Justification - Additional Justification", value: extra.join("\n") },
    { name: "Optional - Override Duplicate Justification", value: duplicate },
  ].filter((f) => f.value !== "");
}
