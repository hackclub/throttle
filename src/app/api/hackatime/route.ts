import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { unlinkedProjects } from "@/lib/hackatime";

/** The signed-in user's Hackatime projects that aren't linked to an aircraft yet. */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to see your Hackatime." }, { status: 401 });
  try {
    const projects = await unlinkedProjects(user.id);
    return NextResponse.json({ connected: projects !== null, projects: projects ?? [] });
  } catch (err) {
    console.error("[hackatime] couldn't load projects", err);
    return NextResponse.json({ error: "Couldn't load your Hackatime. Give it another try." }, { status: 502 });
  }
}
