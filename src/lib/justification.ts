import type { CommitEvidence, EntryProof } from "@/lib/db/schema";
import { formatDate, formatTimestamp } from "@/lib/format";
import { aiMinutes, hackatimeMinutes, type HackatimeTime } from "@/lib/hackatime-time";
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
  /** The part of the hours that was recorded with Lapse. */
  lapseHours: number;
  lapseUrls: string[];
  /** The part of the hours that came from linked Hackatime projects. */
  hackatimeHours: number;
  /** The part of `hackatimeHours` that was AI coding. */
  aiHours: number;
  /** "firmware 12/3/2026-12/5/2026", the way Hack Club wants them written. */
  hackatimeProjects: string[];
  hackatimeIds: number[];
};

/** The id of an entry on its project page, so a link can jump to it. */
export const entryAnchor = (entryId: string) => `entry-${entryId}`;

/** Like 7/20/2026. Hackatime's days are in UTC. */
const usDate = (d: Date) => `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;

/** Takes only the entries and Hackatime time the submission claims hours for. */
export function journalFacts(entries: EntryWithLapses[], hackatime: HackatimeTime[], url: string): JournalFacts {
  const times = entries.map((e) => e.createdAt.getTime());
  const lapses = entries.flatMap((e) => e.lapses);
  return {
    url,
    entries: entries.length,
    photos: entries.reduce((sum, e) => sum + e.photos.length, 0),
    first: times.length ? new Date(Math.min(...times)) : null,
    last: times.length ? new Date(Math.max(...times)) : null,
    lapseHours: minutesToHours(entries.reduce((sum, e) => sum + lapseMinutes(e.lapses), 0)),
    lapseUrls: [...new Set(lapses.map((l) => lapseUrl(l.id)))],
    hackatimeHours: minutesToHours(hackatimeMinutes(hackatime)),
    aiHours: minutesToHours(aiMinutes(hackatime)),
    // The list is separated by commas, so a name can't have one.
    hackatimeProjects: hackatime.map(
      (t) => `${t.name.replaceAll(",", " ")} ${usDate(t.startsAt)}-${usDate(new Date(t.endsAt.getTime() - 1))}`,
    ),
    hackatimeIds: [...new Set(hackatime.map((t) => t.hackatimeId))],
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

/** "120 commits, Jun 21, 2026 to Aug 12, 2026" */
export function commitSummary({ count, first, last }: CommitEvidence): string {
  const parts = [plural(count, "commit", "commits")];
  if (first && last) {
    const [from, to] = [formatDate(new Date(first)), formatDate(new Date(last))];
    parts.push(from === to ? from : `${from} to ${to}`);
  }
  return parts.join(", ");
}

// ---- Warnings ---------------------------------------------------------------

// Said on their own, these don't tell a spot-checker what was looked at.
const VAGUE = [
  /\blooks? (?:good|fine|ok(?:ay)?|right|solid|legit|reasonable)\b/i,
  /\bseems? (?:good|fine|ok(?:ay)?|right|legit|reasonable|believable)\b/i,
  /\b(?:checks? out|lgtm|all good|good (?:job|work|project)|nice (?:job|work|project))\b/i,
  /\b(?:time|hours) (?:is|are) (?:justified|fine|valid|reasonable|believable)\b/i,
  /\breasonable (?:time|hours|amount)\b/i,
  /\bchanges (?:were|have been) made\b/i,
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
export function fullHoursWarning(claimed: number, approved: number, trackedHours: number): string | null {
  const selfReported = claimed - trackedHours;
  if (selfReported < 0.01 || (approved < claimed && !sameHours(approved, claimed))) return null;
  return `You're approving every hour they logged, and ${formatHoursExact(selfReported)} of it wasn't recorded with Lapse or Hackatime. Lower the hours if you have doubts. If not, explain exactly why they're right.`;
}

/**
 * The most hours to approve when some of them are AI coding, which Hack Club
 * counts for a third at most. Makers get their full time, and the reviewer
 * lowers it here.
 */
export const maxHoursWithAi = (claimed: number, aiHours: number) =>
  Math.max(0, Math.floor((claimed - (aiHours * 2) / 3 + 1e-6) * 100) / 100);

export function aiWarning(claimed: number, approved: number, aiHours: number): string | null {
  const most = maxHoursWithAi(claimed, aiHours);
  if (aiHours <= 0 || approved < most || sameHours(approved, most)) return null;
  return `${formatHoursExact(aiHours)} of the Hackatime time is AI coding. Hack Club counts a third of it at most, so approve ${formatHoursExact(most)} or less.`;
}

/** More hours than this need a commit history that shows the work. */
const FEW_COMMITS_HOURS = 5;

export function commitsWarning(commits: CommitEvidence | null, hours: number): string | null {
  if (!commits) return "We couldn't count the commits on GitHub, so check them yourself and write how many there are.";
  if (commits.count > 1 || (commits.count === 1 && hours <= FEW_COMMITS_HOURS)) return null;
  return `The repo has ${commits.count === 0 ? "no commits" : "only 1 commit"} for ${formatHoursExact(hours)} of work. Hack Club wants to see the progress in the commits, so return it or explain why the hours are still right.`;
}

// ---- Airtable ---------------------------------------------------------------

export type AirtableField = { name: string; value: string };

type ApprovedReview = {
  kind: Kind;
  projectTitle: string;
  repoUrl: string | null;
  reviewerName: string | null;
  submittedAt: Date;
  createdAt: Date;
  hoursSubmitted: number;
  hoursOverride: number | null;
  justification: string;
  technicalFeatures: string | null;
  hoursChangeReason: string | null;
  commits: CommitEvidence | null;
  proof: EntryProof[] | null;
};

type Context = {
  facts: JournalFacts;
  /** How many times this kind of review was sent back before this one. */
  sentBack: number;
  /** For a build: the design review that was approved before it. */
  design: { hours: number; approvedAt: Date } | null;
  /** Only staff can open it. It's also how lib/airtable.ts finds a row it already made. */
  reviewUrl: string;
};

/** How the hours were measured, as sentences. */
function trackingText(facts: JournalFacts, claimed: number, approved: number): string[] {
  const sources = [
    facts.lapseHours > 0 && `${formatHoursExact(facts.lapseHours)} was recorded with Lapse`,
    facts.hackatimeHours > 0 && `${formatHoursExact(facts.hackatimeHours)} was tracked by Hackatime`,
  ].filter((s) => s !== false);
  if (sources.length === 0) return ["The hours are self-reported."];
  return [
    `Of the claimed hours, ${sources.join(" and ")}.`,
    ...(facts.hackatimeHours > 0 ? ["Lapses synced to Hackatime are left out of its time, so they aren't counted twice."] : []),
    ...(facts.aiHours > 0
      ? [
          `${formatHoursExact(facts.aiHours)} of the Hackatime time was AI coding${
            aiWarning(claimed, approved, facts.aiHours) ? "" : ", and at most a third of that is in the approved hours"
          }.`,
        ]
      : []),
    "Anything else is self-reported.",
  ];
}

/** Everything a spot-checker needs in one text, laid out like the example Hack Club gives reviewers. */
function writeUp(review: ApprovedReview, { facts, sentBack, design, reviewUrl }: Context): string {
  const claimed = review.hoursSubmitted;
  const approved = review.hoursOverride ?? claimed;
  const phase = review.kind === "design" ? "design" : "build";
  const { commits } = review;

  const ship = [
    `This is the ${phase} ship of ${review.projectTitle} for Throttle. Submitted ${formatTimestamp(review.submittedAt)}.`,
    ...(sentBack > 0 ? [`It was sent back for changes ${plural(sentBack, "time", "times")} before this.`] : []),
    `Approved ${formatTimestamp(review.createdAt)}${review.reviewerName ? ` by ${review.reviewerName}, a Throttle reviewer` : ""}.`,
    ...(design
      ? [
          `This is an update to a project previously submitted to Throttle. Its design was approved for ${formatHoursExact(design.hours)} on ${formatDate(design.approvedAt)}. This update is the finished build, and only the ${formatHoursExact(approved)} of new build work is counted here.`,
        ]
      : []),
  ];

  const time = [
    `The maker logged each work session in a public journal on Throttle. ${trackingText(facts, claimed, approved).join(" ")}`,
    `${journalSummary(review.kind, facts)}.`,
    ...(commits ? [`${commitSummary(commits)}: ${commits.url}`] : []),
    ...(facts.hackatimeProjects.length > 0
      ? [`Hackatime projects: ${facts.hackatimeProjects.join(", ")}`, `Hackatime ID: ${facts.hackatimeIds.join(", ")}`]
      : []),
    ...(facts.lapseUrls.length > 0 ? ["Lapses:", ...facts.lapseUrls.map((url) => `- ${url}`)] : []),
  ];

  const evidence = [
    ...(review.repoUrl ? [`- Code repository: ${review.repoUrl}`] : []),
    `- Public project page and journal: ${facts.url}`,
    ...(review.proof ?? []).map((p) => `- ${facts.url}#${entryAnchor(p.entryId)} - ${p.shows}`),
  ];

  const hours = [
    `Hours claimed: ${formatHoursExact(claimed)}. Hours approved: ${formatHoursExact(approved)}.`,
    sameHours(approved, claimed) ? "No hours were deflated." : hoursChange(review),
  ];

  const sections: [string | null, string[]][] = [
    [null, ship],
    ["Time evidence:", time],
    ["Specific technical features:", review.technicalFeatures ? [review.technicalFeatures] : []],
    ["Supporting evidence:", evidence],
    [null, hours],
    ["Why these hours are right:", [review.justification]],
    [null, [`The full review, which only Throttle staff can open: ${reviewUrl}`]],
  ];
  return sections
    .filter(([, lines]) => lines.length > 0)
    .map(([title, lines]) => [...(title ? [title] : []), ...lines].join("\n"))
    .join("\n\n");
}

/** "Deflated from 10 h to 8 h of design work. The reviewer's reason." */
function hoursChange(review: ApprovedReview): string {
  const claimed = review.hoursSubmitted;
  const approved = review.hoursOverride ?? claimed;
  const phase = review.kind === "design" ? "design" : "build";
  return `${approved < claimed ? "Deflated" : "Raised"} from ${formatHoursExact(claimed)} to ${formatHoursExact(approved)} of ${phase} work.${review.hoursChangeReason ? ` ${review.hoursChangeReason}` : ""}`;
}

/**
 * An approved review as the fields of the "YSWS Project Submission" table, in
 * its order and with its names. Empty ones are left out. Hack Club gets the
 * write-up, which replaces the separate fields. Those are filled in too, so the
 * row can be filtered and still works if someone clears the write-up.
 */
export function airtableFields(review: ApprovedReview, context: Context): AirtableField[] {
  const { facts, design, reviewUrl } = context;
  const claimed = review.hoursSubmitted;
  const approved = review.hoursOverride ?? claimed;

  const tracking = [
    `The maker logged their time in a journal on Throttle: ${journalSummary(review.kind, facts)}.`,
    ...trackingText(facts, claimed, approved),
    `Claimed: ${formatHoursExact(claimed)}. Approved: ${formatHoursExact(approved)}.`,
  ].join(" ");

  // Links go last on their line with nothing after them, so they stay clickable.
  const extra = [
    `The journal for this project can be found here: ${facts.url}`,
    `The review, which only Throttle staff can open: ${reviewUrl}`,
  ];
  let duplicate = "";
  if (design) {
    extra.unshift(
      `This is an update to a project previously submitted to Throttle. Its design was approved for ${formatHoursExact(design.hours)} on ${formatDate(design.approvedAt)}. This update is the finished build, and only the ${formatHoursExact(approved)} of new build work is counted here.`,
    );
    duplicate = `The design and the finished build of an aircraft are submitted to Throttle separately, and both use the same repo. The design was approved for ${formatHoursExact(design.hours)} on ${formatDate(design.approvedAt)}. This is the build, and none of those hours are counted again.`;
  }

  return [
    { name: "Optional - Override Hours Spent", value: String(Math.round(approved * 100) / 100) },
    { name: "Optional - Override Hours Spent Justification", value: writeUp(review, context) },
    { name: "Justification - Hackatime Project Name(s) + Date Range(s)", value: facts.hackatimeProjects.join(", ") },
    { name: "Justification - Submitter Hackatime ID", value: facts.hackatimeIds.join(", ") },
    { name: "Justification - Lapse Links, comma-separated", value: facts.lapseUrls.join(", ") },
    { name: "Justification - Specific Technical Features", value: review.technicalFeatures ?? "" },
    { name: "Justification - Deflation Justification", value: sameHours(approved, claimed) ? "" : hoursChange(review) },
    { name: "Justification - Alternate Tracking Method", value: `${tracking}\nWhy these hours are believable: ${review.justification}` },
    { name: "Justification - Additional Justification", value: extra.join("\n") },
    { name: "Optional - Override Duplicate Justification", value: duplicate },
  ].filter((f) => f.value !== "");
}
