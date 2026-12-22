import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { myLapses, usedLapseIds } from "@/lib/lapse";

/** The signed-in user's Lapses that aren't on a journal entry yet. */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to see your Lapses." }, { status: 401 });
  try {
    const lapses = await myLapses(user.id);
    if (!lapses) return NextResponse.json({ connected: false, lapses: [] });
    const used = await usedLapseIds(lapses.map((l) => l.id));
    return NextResponse.json({ connected: true, lapses: lapses.filter((l) => !used.has(l.id)) });
  } catch (err) {
    console.error("[lapse] couldn't list timelapses", err);
    return NextResponse.json({ error: "Couldn't load your Lapses. Give it another try." }, { status: 502 });
  }
}
