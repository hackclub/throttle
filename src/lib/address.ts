import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import type { ShippingAddress } from "@/app/(workspace)/shop/form-state";
import { seal, unseal } from "@/lib/auth/crypto";
import { fetchAccessToken, issuer } from "@/lib/auth/hackclub";
import type { User } from "@/lib/db/schema";

// Where orders get shipped. These are teenagers' home addresses: they're
// encrypted in the database, only shown to their owner and admins, and never
// put in a log, a URL or a Slack message.

/** At least `min` letters or digits, in any alphabet, so "." and "-" don't pass. */
const real = (min: number, message: string) =>
  z
    .string()
    .trim()
    .max(120, "That's too long.")
    .refine((s) => (s.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= min, message);
const optional = z.string().trim().max(120, "That's too long.");

export const addressSchema = z.object({
  name: real(2, "Who should the package be addressed to?"),
  line1: real(3, "Enter your street address."),
  line2: optional,
  city: real(2, "Enter your city or town."),
  // Plenty of countries have no states or no postal codes.
  region: optional,
  postalCode: optional,
  country: real(2, "Enter your country."),
  phone: optional.refine(
    (s) => (s.match(/\d/g)?.length ?? 0) >= 7,
    "Enter a phone number the courier can call, with its country code.",
  ),
}) satisfies z.ZodType<ShippingAddress>;

/** The lines you'd write on a package. */
export function addressLines(a: ShippingAddress): string[] {
  const town = [a.city, a.region, a.postalCode].filter(Boolean).join(", ");
  return [a.name, a.line1, a.line2, town, a.country, a.phone].filter(Boolean);
}

const PURPOSE = "throttle-shipping-address";

function secret(): string {
  const value = process.env.HCA_CLIENT_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") throw new Error("HCA_CLIENT_SECRET is not set");
  return "local-development";
}

export function sealAddress(address: ShippingAddress): string {
  return seal(JSON.stringify(address), PURPOSE, secret());
}

/** Null if there is none, or it was saved under an older HCA_CLIENT_SECRET. */
export function openAddress(sealed: string | null | undefined): ShippingAddress | null {
  const json = sealed && unseal(sealed, PURPOSE, secret());
  return json ? (JSON.parse(json) as ShippingAddress) : null;
}

// ---- Filling it in from Hack Club ---------------------------------------------
// Like Macondo and Blueprint: the person approves sharing the address they saved
// on Hack Club Auth. It only pre-fills the order form, held in their own cookie
// for half an hour.

export const ADDRESS_OAUTH_COOKIE = "throttle_address_oauth";
const ADDRESS_COOKIE = "throttle_address";

/** Hack Club has to give our app the `address` scope first. Without it, people hit an error page. */
export function hackClubAddressEnabled(): boolean {
  return process.env.HCA_ADDRESS === "true";
}

const identitySchema = z.object({
  identity: z.object({
    id: z.string(),
    addresses: z
      .array(
        z.object({
          first_name: z.string().nullish(),
          last_name: z.string().nullish(),
          line_1: z.string().nullish(),
          line_2: z.string().nullish(),
          city: z.string().nullish(),
          state: z.string().nullish(),
          postal_code: z.string().nullish(),
          country: z.string().nullish(),
          phone_number: z.string().nullish(),
          primary: z.boolean().nullish(),
        }),
      )
      .nullish(),
  }),
});

const countryNames = new Intl.DisplayNames("en", { type: "region" });

/** Hack Club stores "SG"; a package needs "Singapore". */
function countryName(code: string): string {
  return /^[A-Z]{2}$/.test(code) ? (countryNames.of(code) ?? code) : code;
}

/** Reads their main address from Hack Club and keeps it for the order form. False if they have none. */
export async function importHackClubAddress(
  user: Pick<User, "hcaId">,
  code: string,
  codeVerifier: string,
): Promise<boolean> {
  const token = await fetchAccessToken(code, codeVerifier);
  const res = await fetch(`${issuer()}/api/v1/me`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Hack Club Auth returned HTTP ${res.status}`);
  const parsed = identitySchema.safeParse(await res.json());
  // Not the zod error: it can quote what it was given.
  if (!parsed.success) throw new Error("Hack Club Auth sent an address we couldn't read");
  const { identity } = parsed.data;
  if (identity.id !== user.hcaId) throw new Error("Signed in to a different Hack Club account");

  const saved = identity.addresses?.find((a) => a.primary) ?? identity.addresses?.[0];
  if (!saved) return false;
  const address: ShippingAddress = {
    name: [saved.first_name, saved.last_name].filter(Boolean).join(" "),
    line1: saved.line_1 ?? "",
    line2: saved.line_2 ?? "",
    city: saved.city ?? "",
    region: saved.state ?? "",
    postalCode: saved.postal_code ?? "",
    country: countryName(saved.country ?? ""),
    phone: saved.phone_number ?? "",
  };
  (await cookies()).set(ADDRESS_COOKIE, sealAddress(address), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/shop",
    maxAge: 30 * 60,
  });
  return true;
}

export async function importedAddress(): Promise<ShippingAddress | null> {
  return openAddress((await cookies()).get(ADDRESS_COOKIE)?.value);
}

/** Must run in a Server Action or Route Handler (it deletes a cookie). */
export async function forgetImportedAddress(): Promise<void> {
  (await cookies()).delete({ name: ADDRESS_COOKIE, path: "/shop" });
}
