import Link from "next/link";
import { cx } from "@/components/ui/cx";

export const TABS = [
  { key: "log", label: "Journal" },
  { key: "submissions", label: "Submissions" },
  { key: "bom", label: "BOM", ownerOnly: true },
] as const;

export type TabKey = (typeof TABS)[number]["key"];

const tabsFor = (isOwner: boolean) => TABS.filter((t) => isOwner || !("ownerOnly" in t));

/**
 * Submissions hold review feedback, so visitors only ever get the journal. The
 * parts list is the maker's alone.
 */
export function parseTab(value: string | string[] | undefined, isPublic: boolean, isOwner: boolean): TabKey {
  const v = Array.isArray(value) ? value[0] : value;
  return (!isPublic && tabsFor(isOwner).find((t) => t.key === v)?.key) || "log";
}

export function ProjectTabs({ projectId, active, isOwner }: { projectId: string; active: TabKey; isOwner: boolean }) {
  return (
    <nav aria-label="Project sections" className="flex gap-6 overflow-x-auto overflow-y-hidden border-b border-line">
      {tabsFor(isOwner).map((t) => {
        const current = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.key === "log" ? `/projects/${projectId}` : `/projects/${projectId}?tab=${t.key}`}
            scroll={false}
            aria-current={current ? "page" : undefined}
            className={cx(
              "-mb-px shrink-0 border-b-2 pb-2.5 font-mono text-sm whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hc-blue/40",
              current
                ? "border-hc-blue text-hc-dark"
                : "border-transparent text-hc-muted hover:text-hc-dark",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
