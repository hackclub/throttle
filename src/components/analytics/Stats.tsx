import Link from "next/link";
import type { ReactNode } from "react";
import { adminUserHref, panel } from "@/components/admin/AdminUI";
import { cx } from "@/components/ui/cx";
import type { Maker, ProjectRow } from "@/lib/analytics/types";

/** The big numbers at the top of a page. */
export function StatCards({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{children}</div>;
}

export function StatCard({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className={cx(panel, "min-w-0 p-5")}>
      <p className="text-sm text-hc-muted">{label}</p>
      <p className="mt-2 font-mono text-2xl font-medium tabular-nums">{value}</p>
      {note && <p className="mt-2 text-sm text-hc-muted">{note}</p>}
    </div>
  );
}

/** Smaller numbers inside a panel. */
export function MiniStats({ items }: { items: { label: string; value: ReactNode; note?: ReactNode }[] }) {
  return (
    <dl className="flex flex-wrap gap-px overflow-hidden rounded-lg border border-line bg-line">
      {items.map((item) => (
        <div key={item.label} className={cx("flex-1 bg-white p-4", items.length > 6 ? "min-w-36 basis-[22%]" : "basis-36")}>
          <dt className="text-xs text-hc-muted">{item.label}</dt>
          <dd className="mt-1 font-mono text-lg tabular-nums">{item.value}</dd>
          {item.note && <dd className="mt-1 text-xs text-hc-muted">{item.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

const nameLink = "min-w-0 truncate hover:underline focus-visible:underline focus-visible:outline-none";

export function analyticsProjectHref(id: string): string {
  return `/admin/analytics/projects/${id}`;
}

export function analyticsMakerHref(number: number): string {
  return `/admin/analytics/makers/${number}`;
}

/** Opens how the project compares. */
export function ProjectLink({ project, className }: { project: Pick<ProjectRow, "id" | "title">; className?: string }) {
  return (
    <Link href={analyticsProjectHref(project.id)} title={project.title} className={cx(nameLink, "font-medium", className)}>
      {project.title}
    </Link>
  );
}

/** Opens how the maker compares. */
export function MakerLink({ maker, className }: { maker: Maker | null; className?: string }) {
  if (!maker) return <span className={cx("text-hc-muted", className)}>Unknown</span>;
  return (
    <Link href={analyticsMakerHref(maker.number)} className={cx(nameLink, className)}>
      {maker.name}
    </Link>
  );
}

/** For reviewers, who may not have a project to compare. */
export function ReviewerLink({ reviewer }: { reviewer: Maker | null }) {
  if (!reviewer) return <span className="text-hc-muted">Unknown</span>;
  return (
    <Link href={adminUserHref(reviewer.number)} className={nameLink}>
      {reviewer.name}
    </Link>
  );
}

/** The dark line under a page title that sums up the last day. */
export function Strip({ label, items }: { label: string; items: { label: string; value: ReactNode }[] }) {
  return (
    <div className={cx(panel, "flex flex-wrap items-baseline gap-x-6 gap-y-2 px-5 py-3 text-sm")}>
      <span className="font-bold">{label}</span>
      {items.map((item) => (
        <span key={item.label} className="text-hc-muted">
          {item.label} <span className="font-mono font-medium text-hc-dark tabular-nums">{item.value}</span>
        </span>
      ))}
    </div>
  );
}
