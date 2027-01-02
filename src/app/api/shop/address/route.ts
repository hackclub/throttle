import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { ADDRESS_OAUTH_COOKIE, hackClubAddressEnabled } from "@/lib/address";
import { randomToken, sha256Base64Url } from "@/lib/auth/crypto";
import {
  OAUTH_COOKIE_MAX_AGE,
  appUrl,
  getDiscovery,
  hackClubCredentials,
  redirectUri,
} from "@/lib/auth/hackclub";
import { getCurrentUser } from "@/lib/auth/session";
import { goalKey } from "@/lib/shop";
import { findForSale } from "@/lib/shop-items";

/** Sends someone to Hack Club Auth to share their address. ?item= is what they're ordering. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/signin", appUrl()));

  const item = await findForSale(request.nextUrl.searchParams.get("item"));
  if (!item || !hackClubAddressEnabled()) return NextResponse.redirect(new URL("/shop", appUrl()));
  const key = goalKey(item);

  const state = randomToken(16);
  const verifier = randomToken(32);
  let url: URL;
  try {
    url = new URL((await getDiscovery()).authorization_endpoint);
    url.search = new URLSearchParams({
      response_type: "code",
      client_id: hackClubCredentials().clientId,
      redirect_uri: redirectUri(),
      scope: "openid address",
      state,
      code_challenge: sha256Base64Url(verifier),
      code_challenge_method: "S256",
    }).toString();
  } catch (err) {
    console.error("[shop] Hack Club Auth unavailable", err);
    return NextResponse.redirect(
      new URL(`/shop/order?item=${encodeURIComponent(key)}&address=failed`, appUrl()),
    );
  }

  (await cookies()).set(ADDRESS_OAUTH_COOKIE, `${state}.${verifier}.${key}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: OAUTH_COOKIE_MAX_AGE,
  });
  return NextResponse.redirect(url);
}
