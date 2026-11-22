import "server-only";
import { sql, type SQL, type SQLWrapper } from "drizzle-orm";

/**
 * SQL version of displayNameOf(): the display name, or the first word of the legal
 * name when it's missing. Pass the users table or an alias of it. Use
 * `displayNameSql<string | null>(t)` when `t` is left joined.
 */
export function displayNameSql<T extends string | null = string>(t: {
  name: SQLWrapper;
  displayName: SQLWrapper;
}): SQL<T> {
  return sql<T>`coalesce(nullif(${t.displayName}, ''), split_part(trim(${t.name}), ' ', 1))`;
}
