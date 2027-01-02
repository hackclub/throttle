import { explorerRows, parseSort, projectsCsv, reviewsCsv } from "@/lib/analytics/explorer";
import { applyFilters, parseFilters } from "@/lib/analytics/filters";
import { loadDataset } from "@/lib/analytics/load";
import { isoDay } from "@/lib/analytics/time";
import { requireAdmin } from "@/lib/auth/session";

export async function GET(request: Request): Promise<Response> {
  await requireAdmin();
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const { what } = params;
  if (what !== "projects" && what !== "reviews") return new Response("Unknown export", { status: 400 });

  const scope = applyFilters(await loadDataset(), parseFilters(params));
  const csv = what === "projects" ? projectsCsv(explorerRows(scope, parseSort(params.sort))) : reviewsCsv(scope);

  // The byte order mark makes Excel read names as UTF-8.
  return new Response(`\uFEFF${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="throttle-${what}-${isoDay(scope.now)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
