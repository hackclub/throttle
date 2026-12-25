import { cookies } from "next/headers";
import { NextResponse, connection, type NextRequest } from "next/server";
import {
  OAUTH_COOKIE,
  OAUTH_COOKIE_MAX_AGE,
  appUrl,
  getDiscovery,
  hackClubCredentials,
  redirectUri,
} from "@/lib/auth/hackclub";
import { randomToken, sha256Base64Url } from "@/lib/auth/crypto";
import { DETAILS_SCOPE, detailsEnabled } from "@/lib/hca-details";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET(request: NextRequest) {
  // Every visit needs a fresh state/PKCE pair; never prerender this.
  await connection();
  let authorizationEndpoint: string;
  let clientId: string;
  try {
    clientId = hackClubCredentials().clientId;
    authorizationEndpoint = (await getDiscovery()).authorization_endpoint;
  } catch (err) {
    console.error("[auth] hack club sign-in unavailable", err);
    return NextResponse.redirect(new URL("/signin?error=hackclub", appUrl()));
  }

  // "Email me a login code": Hack Club Auth sends and checks the code itself.
  // We only pass the address along so it arrives pre-filled.
  const email = (request.nextUrl.searchParams.get("email") ?? "").trim();
  const loginHint = email.length <= 254 && EMAIL_RE.test(email) ? email : null;

  const state = randomToken(16);
  const verifier = randomToken(32);

  (await cookies()).set(OAUTH_COOKIE, `${state}.${verifier}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: OAUTH_COOKIE_MAX_AGE,
  });

  const url = new URL(authorizationEndpoint);
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri(),
    scope: `openid email profile slack_id verification_status${detailsEnabled() ? ` ${DETAILS_SCOPE}` : ""}`,
    state,
    code_challenge: sha256Base64Url(verifier),
    code_challenge_method: "S256",
  });
  if (loginHint) params.set("login_hint", loginHint);
  url.search = params.toString();

  return NextResponse.redirect(url);
}
