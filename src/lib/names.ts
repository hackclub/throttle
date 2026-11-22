// Safe to import from client components.

type Named = { name: string; displayName?: string | null };

/**
 * The name a person goes by. `name` is their legal name from Hack Club Auth,
 * which only staff should see (on the users and grants pages). Older rows
 * have no displayName until the person signs in again.
 *
 * SQL queries use displayNameSql<string>() in src/lib/db/names.ts, which follows the
 * same rule.
 */
export function displayNameOf(user: Named): string {
  return user.displayName || user.name.trim().split(/\s+/)[0] || user.name;
}
