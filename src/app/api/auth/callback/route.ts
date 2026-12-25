import { cookies } from "next/headers";
import { NextResponse, after, type NextRequest } from "next/server";
import { AuthStepError, OAUTH_COOKIE, appUrl, exchangeCode } from "@/lib/auth/hackclub";
import { safeEqual } from "@/lib/auth/crypto";
import { createSession, getCurrentUser } from "@/lib/auth/session";
import { upsertUser } from "@/lib/auth/users";
import { ADDRESS_OAUTH_COOKIE, importHackClubAddress } from "@/lib/address";
import { isBanned } from "@/lib/db/bans";
import { detailsEnabled, saveDetailsAccess } from "@/lib/hca-details";

// Sends people back to /signin with a short reason code, and logs the details
// server-side (Vercel → Logs, search "[auth]").
function fail(reason: string, detail?: unknown) {
  console.error(`[auth] hack club callback failed: ${reason}`, detail ?? "");
  const url = new URL("/signin", appUrl());
  url.searchParams.set("error", "hackclub");
  url.searchParams.set("reason", reason);
  return NextResponse.redirect(url);
}

/** The way back from /api/shop/address, which shares this callback. */
async function finishAddress(params: URLSearchParams, verifier: string, item: string) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/signin", appUrl()));

  const url = new URL("/shop/order", appUrl());
  url.searchParams.set("item", item);
  let result = "failed";
  const code = params.get("code");
  if (code) {
    try {
      result = (await importHackClubAddress(user, code, verifier)) ? "filled" : "none";
    } catch (err) {
      console.error("[shop] couldn't get a Hack Club address", err);
    }
  }
  url.searchParams.set("address", result);
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const store = await cookies();
  const [addressState, addressVerifier, item] = store.get(ADDRESS_OAUTH_COOKIE)?.value.split(".") ?? [];
  const returnedState = request.nextUrl.searchParams.get("state");
  if (addressState && addressVerifier && item && returnedState && safeEqual(returnedState, addressState)) {
    store.delete(ADDRESS_OAUTH_COOKIE);
    return finishAddress(request.nextUrl.searchParams, addressVerifier, item);
  }

  const saved = store.get(OAUTH_COOKIE)?.value;
  store.delete(OAUTH_COOKIE); // one shot, whatever happens next

  const params = request.nextUrl.searchParams;
  const providerError = params.get("error");
  if (providerError) {
    // e.g. access_denied, invalid_scope. Keep it to a safe slug.
    const slug = providerError.toLowerCase().replace(/[^a-z_]/g, "").slice(0, 40);
    return fail(`provider_${slug || "error"}`, params.get("error_description"));
  }

  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state) return fail("no_code");

  const [savedState, verifier] = saved?.split(".") ?? [];
  // Usually means sign-in started on a different domain than APP_URL, or the
  // 10-minute window ran out.
  if (!savedState || !verifier) return fail("cookie_missing", `host=${request.nextUrl.host} app=${appUrl()}`);
  if (!safeEqual(state, savedState)) return fail("state_mismatch");

  let signIn;
  try {
    signIn = await exchangeCode(code, verifier);
  } catch (err) {
    return fail(err instanceof AuthStepError ? err.step : "token", err);
  }

  try {
    const user = await upsertUser(signIn.profile);
    if (await isBanned(user.id)) return fail("banned");
    await createSession(user.id);
    if (detailsEnabled()) {
      // Signing in works without this. The submit page sends them back here if it's missing.
      const { accessToken } = signIn;
      after(() =>
        saveDetailsAccess(user, accessToken).catch((err) =>
          console.error("[details] sign-in didn't share details", err),
        ),
      );
    }
  } catch (err) {
    return fail("database", err);
  }

  return NextResponse.redirect(new URL("/hangar", appUrl()));
}
