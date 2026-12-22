import Link from "next/link";
import { cx } from "@/components/ui/cx";

export const TABS = [
  { key: "log", label: "Flight log" },
  { key: "bom", label: "BOM" },
  { key: "submissions", label: "Submissions" },
] as const;

export type TabKey = (typeof TABS)[number]["key"];

/** Submissions hold review feedback, so visitors don't get that tab. */
const tabsFor = (isPublic: boolean) => TABS.filter((t) => !isPublic || t.key !== "submissions");

export function parseTab(value: string | string[] | undefined, isPublic: boolean): TabKey {
  const v = Array.isArray(value) ? value[0] : value;
  return tabsFor(isPublic).find((t) => t.key === v)?.key ?? "log";
}

export function ProjectTabs({ projectId, active, isPublic }: {
  projectId: string;
  active: TabKey;
  isPublic: boolean;
}) {
  return (
    <nav aria-label="Project sections" className="flex gap-6 overflow-x-auto border-b border-line">
      {tabsFor(isPublic).map((t) => {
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
