import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/auth/crypto";
import { appUrl } from "@/lib/auth/hackclub";
import { getCurrentUser } from "@/lib/auth/session";
import { LAPSE_COOKIE, connectLapse } from "@/lib/lapse";

export async function GET(request: NextRequest) {
  const store = await cookies();
  const saved = store.get(LAPSE_COOKIE)?.value;
  store.delete(LAPSE_COOKIE); // one shot, whatever happens next

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/signin", appUrl()));

  const [savedState, verifier, project] = saved?.split(".") ?? [];
  if (!savedState || !verifier || !project) return NextResponse.redirect(new URL("/hangar", appUrl()));
  const back = (result: "connected" | "failed") =>
    NextResponse.redirect(new URL(`/projects/${project}?lapse=${result}#log`, appUrl()));

  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state || !safeEqual(state, savedState)) {
    const reason = (params.get("error") ?? "bad state").replace(/[^a-z_ ]/gi, "").slice(0, 40);
    console.error(`[lapse] connect failed: ${reason}`);
    return back("failed");
  }

  try {
    await connectLapse(user.id, code, verifier);
  } catch (err) {
    console.error("[lapse] connect failed", err);
    return back("failed");
  }
  return back("connected");
}
