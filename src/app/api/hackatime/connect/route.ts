import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { randomToken, sha256Base64Url } from "@/lib/auth/crypto";
import { appUrl } from "@/lib/auth/hackclub";
import { getCurrentUser } from "@/lib/auth/session";
import { HACKATIME_COOKIE, HACKATIME_COOKIE_MAX_AGE, hackatimeAuthorizeUrl } from "@/lib/hackatime";

/** Sends a maker to Hackatime to approve access. ?project= is where they come back to. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/signin", appUrl()));

  const project = request.nextUrl.searchParams.get("project") ?? "";
  if (!/^\d{1,12}$/.test(project)) return NextResponse.redirect(new URL("/hangar", appUrl()));

  const state = randomToken(16);
  const verifier = randomToken(32);
  const url = hackatimeAuthorizeUrl(state, sha256Base64Url(verifier));
  if (!url) return NextResponse.redirect(new URL(`/projects/${project}?hackatime=failed#hackatime`, appUrl()));

  (await cookies()).set(HACKATIME_COOKIE, `${state}.${verifier}.${project}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: HACKATIME_COOKIE_MAX_AGE,
  });
  return NextResponse.redirect(url);
}
