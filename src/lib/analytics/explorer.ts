import { STATUS_LABEL } from "@/lib/status";
import { hoursOf, type Scope } from "./filters";
import { sum } from "./math";
import { cutsIn } from "./tiers";
import type { Maker, ProjectRow } from "./types";

// Every project in one sortable table, and the same thing as CSV.

export type ExplorerRow = {
  project: ProjectRow;
  maker: Maker | null;
  hours: number;
  entries: number;
  reviews: number;
  /** Hours reviewers took off, or null before anything was approved. */
  cut: number | null;
  grantCents: number;
  fuel: number;
};

export const EXPLORER_SORTS = ["id", "title", "maker", "tier", "status", "hours", "entries", "reviews", "cut", "grant", "fuel", "created"] as const;
export type ExplorerSort = (typeof EXPLORER_SORTS)[number];

/** "-hours" is highest first. Newest projects first when there's nothing valid. */
export function parseSort(value: string | undefined): { by: ExplorerSort; down: boolean } {
  const down = value?.startsWith("-") ?? false;
  const by = EXPLORER_SORTS.find((s) => s === value?.replace(/^-/, ""));
  return by ? { by, down } : { by: "created", down: true };
}

const STATUS_ORDER = Object.keys(STATUS_LABEL);

const sortKey: Record<ExplorerSort, (row: ExplorerRow) => number | string> = {
  id: (r) => Number(r.project.id),
  title: (r) => r.project.title.toLowerCase(),
  maker: (r) => r.maker?.name.toLowerCase() ?? "",
  tier: (r) => r.project.tier,
  status: (r) => STATUS_ORDER.indexOf(r.project.status),
  hours: (r) => r.hours,
  entries: (r) => r.entries,
  reviews: (r) => r.reviews,
  cut: (r) => r.cut ?? -1,
  grant: (r) => r.grantCents,
  fuel: (r) => r.fuel,
  created: (r) => r.project.createdAt,
};

export function explorerRows(scope: Scope, { by, down }: { by: ExplorerSort; down: boolean }): ExplorerRow[] {
  const key = sortKey[by];
  return scope.projects
    .map((project) => {
      const reviews = scope.reviewsOf.get(project.id) ?? [];
      const approved = reviews.filter((r) => r.result === "approved");
      return {
        project,
        maker: scope.maker.get(project.ownerId) ?? null,
        hours: hoursOf(scope, project.id),
        entries: scope.entriesOf.get(project.id)?.length ?? 0,
        reviews: reviews.length,
        cut: approved.length ? cutsIn(reviews).hours : null,
        grantCents: sum(approved.map((r) => r.grantCents)),
        fuel: sum(approved.map((r) => r.fuel)),
      };
    })
    .sort((a, b) => {
      const x = key(a);
      const y = key(b);
      const order = typeof x === "string" && typeof y === "string" ? x.localeCompare(y) : Number(x) - Number(y);
      return (down ? -order : order) || Number(b.project.id) - Number(a.project.id);
    });
}

type Cell = string | number | boolean | null;

/** Titles and names come from makers, so nothing may start a formula in a spreadsheet. */
function csvCell(value: Cell): string {
  if (value === null) return "";
  if (typeof value !== "string") return String(value);
  const safe = /^[\s]*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const round = (n: number) => Math.round(n * 100) / 100;
const iso = (ms: number) => new Date(ms).toISOString();

export function projectsCsv(rows: ExplorerRow[]): string {
  return toCsv(
    ["id", "title", "maker", "maker_number", "tier", "status", "hours", "journal_entries", "reviews", "hours_cut", "grant_usd", "fuel", "repo", "started_at"],
    rows.map((r) => [
      r.project.id, r.project.title, r.maker?.name ?? null, r.maker?.number ?? null, r.project.tier,
      STATUS_LABEL[r.project.status], round(r.hours), r.entries, r.reviews, r.cut === null ? null : round(r.cut),
      r.grantCents / 100, r.fuel, r.project.repoUrl, iso(r.project.createdAt),
    ]),
  );
}

export function reviewsCsv(scope: Scope): string {
  return toCsv(
    ["project_id", "title", "review", "result", "reviewer", "hours_sent_in", "hours_approved", "grant_usd", "fuel", "submitted_at", "reviewed_at", "feedback"],
    scope.reviews.map((r) => [
      r.projectId, scope.project.get(r.projectId)?.title ?? null, r.kind === "design" ? "design" : "build", r.result,
      scope.maker.get(r.reviewerId)?.name ?? null, round(r.claimed), r.result === "approved" ? round(r.approved) : null,
      r.grantCents / 100, r.fuel, iso(r.submittedAt), iso(r.createdAt), r.feedback,
    ]),
  );
}
