"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { displayNameOf } from "@/lib/names";
import { slackProfile } from "@/lib/slack";
import { MAX_BIO_CHARS, MAX_NAME_CHARS, type ProfileState } from "./form-state";

/** One line, without characters that are invisible or flip the text around them. */
function cleanLine(value: FormDataEntryValue | null): string {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/[\p{Cc}\p{Bidi_Control}\u200b\u2060\ufeff]/gu, "")
    .trim();
}

/** People edit their own. Admins can edit anyone's, to clean up a bad name or bio. */
export async function saveProfile(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const viewer = await requireUser();
  const userId = String(formData.get("userId") ?? "");
  if (userId !== viewer.id && viewer.role !== "admin") return { error: "You can only edit your own profile." };

  const name = cleanLine(formData.get("name"));
  const bio = cleanLine(formData.get("bio"));
  const fieldErrors: NonNullable<ProfileState["fieldErrors"]> = {};
  if (name.length > MAX_NAME_CHARS) fieldErrors.name = `Keep it under ${MAX_NAME_CHARS + 1} characters.`;
  else if (name && !/[\p{L}\p{N}]/u.test(name)) fieldErrors.name = "Use at least one letter or number.";
  if (bio.length > MAX_BIO_CHARS) fieldErrors.bio = `Keep it under ${MAX_BIO_CHARS + 1} characters.`;
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  const db = await getDb();
  const [target] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!target) return { error: "That profile doesn't exist." };

  // An empty name goes back to the one from Slack, straight away.
  let naming: { displayName?: string | null; nameIsCustom?: boolean; avatarUrl?: string } = {};
  if (name) {
    naming = { displayName: name, nameIsCustom: true };
  } else if (target.nameIsCustom) {
    const slack = target.slackId ? await slackProfile(target.slackId) : null;
    if (target.slackId && !slack) {
      return { fieldErrors: { name: "We couldn't get your Slack name just now. Try again in a minute." } };
    }
    naming = {
      displayName: slack?.name ?? null,
      nameIsCustom: false,
      ...(slack?.avatarUrl ? { avatarUrl: slack.avatarUrl } : {}),
    };
  }

  const [saved] = await db
    .update(users)
    .set({ ...naming, bio: bio || null })
    .where(eq(users.id, userId))
    .returning();
  const [from, to] = [displayNameOf(target), displayNameOf(saved)];
  if (from !== to || viewer.id !== userId) {
    await logAudit(viewer.id, "user.profile", "user", userId, {
      ...(from !== to ? { from, to } : {}),
      ...(target.bio !== saved.bio ? { bioChanged: true } : {}),
    });
  }

  // The name is in the header and on every page that lists people.
  revalidatePath("/", "layout");
  return { saved: true };
}
