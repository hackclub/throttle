import "server-only";
import { count, eq } from "drizzle-orm";
import { airtableEnabled, countToSend } from "@/lib/airtable";
import { getDb } from "@/lib/db";
import { submissions } from "@/lib/db/schema";
import { countOrdersToFulfil } from "@/lib/orders";
import { listGrantsToSend } from "@/lib/reviews";

export type AdminCounts = Partial<Record<string, number>>;

/** What's waiting on an admin, by the page that handles it. */
export async function getAdminCounts(): Promise<AdminCounts> {
  const db = await getDb();
  const [[pending], approved, grants, orders] = await Promise.all([
    db.select({ n: count() }).from(submissions).where(eq(submissions.status, "pending")),
    airtableEnabled() ? countToSend() : 0,
    listGrantsToSend(),
    countOrdersToFulfil(),
  ]);
  return {
    "/admin/reviews": pending?.n,
    "/admin/approved": approved,
    "/admin/grants": grants.length,
    "/admin/fulfilment": orders,
  };
}
