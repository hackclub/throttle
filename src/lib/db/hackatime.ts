import "server-only";
import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { projectHackatime } from "@/lib/db/schema";

/** SQL version of hackatimeMinutes(hackatimeIn(rows, phase)): the linked time that counts for a phase. */
export function hackatimeMinutesSql(projectId: SQLWrapper, phase: "design" | "build"): SQL {
  const seconds = phase === "design" ? projectHackatime.designSeconds : projectHackatime.buildSeconds;
  return sql`(select coalesce(sum(${seconds}) / 60, 0) from ${projectHackatime} where ${projectHackatime.projectId} = ${projectId})`;
}
