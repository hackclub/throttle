"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { logAudit } from "@/lib/audit";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { resolutions, users, type User } from "@/lib/db/schema";
import { journaledDays } from "@/lib/maker-streak";
import { profileHref } from "@/lib/profiles";
import { lockMaker, syncResolution } from "@/lib/streak-bonuses";
import { RESOLUTION_MIN_DAYS, RESOLUTION_NOTE_MAX, resolutionMaxGoal, streakDay, streakFrom, validTimeZone } from "@/lib/streaks";
import type { ResolutionState } from "./form-state";

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

function revalidate(user: User): void {
  revalidatePath("/hangar");
  revalidatePath(profileHref(user.number));
}

/** Saves the zone if it's a real one and new. Returns the one to use. */
async function keepTimeZone(user: User, value: unknown): Promise<string | null> {
  const zone = validTimeZone(value);
  if (!zone || zone === user.timeZone) return zone ?? user.timeZone;
  const db = await getDb();
  await db.update(users).set({ timeZone: zone }).where(eq(users.id, user.id));
  // Not which zone: it says roughly where they live.
  await logAudit(user.id, "user.timezone", "user", user.id);
  return zone;
}

export async function saveResolution(_prev: ResolutionState, formData: FormData): Promise<ResolutionState> {
  const user = await requireUser();
  const zone = await keepTimeZone(user, str(formData, "timeZone"));
  const today = streakDay(new Date(), zone);
  const streak = streakFrom((await journaledDays([user.id])).get(user.id) ?? [], today);

  const rawGoal = str(formData, "goalDays").trim();
  const goalDays = /^\d{1,4}$/.test(rawGoal) ? Number(rawGoal) : null;
  const note = str(formData, "note").replace(/[\s\p{Cc}]+/gu, " ").trim() || null;

  const db = await getDb();
  const result = await db.transaction(async (tx): Promise<ResolutionState> => {
    // So it can't be kept while the goal is being changed.
    await lockMaker(tx, user.id);
    const [before] = await tx.select().from(resolutions).where(eq(resolutions.userId, user.id)).limit(1);
    const max = resolutionMaxGoal(streak, before?.startsOn ?? today, today);

    const fieldErrors: NonNullable<ResolutionState["fieldErrors"]> = {};
    if (note && note.length > RESOLUTION_NOTE_MAX) {
      fieldErrors.note = `Keep it under ${RESOLUTION_NOTE_MAX} characters.`;
    }
    // An unchanged goal isn't checked again, so the note can be changed any time.
    if (goalDays === null) {
      fieldErrors.goalDays = "Type a whole number of days.";
    } else if (goalDays !== before?.goalDays) {
      if (before?.keptAt) {
        fieldErrors.goalDays = "You've kept this one, so the number stays.";
      } else if (before && goalDays < before.goalDays && today !== before.startsOn) {
        fieldErrors.goalDays = "You can only lower it on the day you made it.";
      } else if (max < RESOLUTION_MIN_DAYS) {
        fieldErrors.goalDays = "There aren't enough days left to set this.";
      } else if (goalDays < RESOLUTION_MIN_DAYS || goalDays > max) {
        fieldErrors.goalDays = `Pick between ${RESOLUTION_MIN_DAYS} and ${max} days.`;
      }
    }
    if (goalDays === null || Object.keys(fieldErrors).length > 0) return { fieldErrors };

    if (!before) {
      await tx.insert(resolutions).values({ userId: user.id, goalDays, note, startsOn: today });
      await logAudit(user.id, "resolution.create", "user", user.id, { goalDays, startsOn: today }, tx);
    } else if (goalDays !== before.goalDays || note !== before.note) {
      await tx.update(resolutions).set({ goalDays, note }).where(eq(resolutions.userId, user.id));
      await logAudit(
        user.id,
        "resolution.update",
        "user",
        user.id,
        { fromDays: before.goalDays, goalDays, noteChanged: note !== before.note },
        tx,
      );
    }
    return { savedAt: Date.now() };
  });
  if (!result.savedAt) return result;

  // It's saved either way, and the timer catches up if this fails.
  await syncResolution(user.id).catch((err) => {
    console.error(`[streaks] resolution sync failed: ${err instanceof Error ? err.name : "unknown"}`);
  });
  revalidate(user);
  return result;
}

/** Whether the bot may DM them before their streak ends. */
export async function setStreakDms(on: boolean): Promise<void> {
  const user = await requireUser();
  if (typeof on !== "boolean" || on === user.streakDms) return;
  const db = await getDb();
  await db.update(users).set({ streakDms: on }).where(eq(users.id, user.id));
  await logAudit(user.id, "user.streak_dms", "user", user.id, { on });
  revalidate(user);
}

/** The browser's time zone, so a day ends on the maker's own clock. */
export async function saveTimeZone(timeZone: string): Promise<void> {
  const user = await requireUser();
  const zone = validTimeZone(timeZone);
  if (!zone || zone === user.timeZone) return;
  await keepTimeZone(user, zone);
  revalidate(user);
}
