import { NextResponse, type NextRequest } from "next/server";
import { BibleError, createPaidBooking, idempotencyKeyFor, type CreatePaidBookingBody } from "@/lib/reserve/bible";
import { guard, fromError, readJson, bad, looksLikeBot, intParam } from "@/lib/reserve/route";
import { isEmail, isUsPhone, isWebsiteEventId, phoneDigits } from "@/lib/reserve/format";
import type { PaidBookingStart } from "@/lib/reserve/types";

export const dynamic = "force-dynamic";

const ID_MAX = Number.MAX_SAFE_INTEGER;
const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * The checkout link must be an https URL. Stripe's is checkout.stripe.com; any
 * other host is still followed (Stripe allows a custom checkout domain) but logged.
 */
function isCheckoutUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    if (u.hostname !== "checkout.stripe.com") console.warn(`[reserve] paid booking: checkout host is ${u.hostname}`);
    return true;
  } catch {
    return false;
  }
}

/**
 * POST /api/reserve/paid-bookings — ask the Bible to hold the spot and start a
 * Stripe Checkout. The browser gets back the checkout URL to redirect to. No
 * amount is ever sent from here: the Bible prices the booking itself.
 */
export async function POST(req: NextRequest) {
  const stop = await guard(req, "paid-booking");
  if (stop) return stop;
  const body = await readJson(req);
  // A bot gets nothing to redirect to, and no spot is held.
  if (looksLikeBot(body)) return bad("Something went wrong. Please try again.");

  const website_event_id = s(body.website_event_id, 100);
  const seating_id = intParam(body.seating_id, 1, ID_MAX);
  const package_id = body.package_id == null ? null : intParam(body.package_id, 1, ID_MAX);
  const kind = body.kind === "ga" || body.kind === "table" ? body.kind : null;
  const table_id = body.table_id == null ? null : intParam(body.table_id, 1, ID_MAX);
  const party_size = intParam(body.party_size, 1, 100);

  if (!isWebsiteEventId(website_event_id)) return bad("Pick an event.");
  if (seating_id === null) return bad("Pick a seating.");
  if (body.package_id != null && package_id === null) return bad("Pick a package.");
  if (!kind) return bad("Pick general admission or a table.");
  if (kind === "table" && table_id === null) return bad("Pick a table.");
  if (party_size === null) return bad("Pick how many guests.");
  if (body.policy_ack !== true) return bad("Please read and accept the policies before you pay.");

  const payload: CreatePaidBookingBody = {
    website_event_id,
    seating_id,
    ...(package_id ? { package_id } : {}),
    kind,
    ...(kind === "table" ? { table_id } : {}),
    party_size,
    policy_ack: true,
  };

  const lookup = s(body.lookup_token, 2000);
  if (lookup) {
    payload.lookup_token = lookup;
  } else {
    const g = (body.guest && typeof body.guest === "object" ? body.guest : {}) as Record<string, unknown>;
    const guest = {
      first_name: s(g.first_name, 100),
      last_name: s(g.last_name, 100),
      email: s(g.email, 200),
      phone: phoneDigits(s(g.phone, 40)),
    };
    if (!guest.first_name || !guest.last_name || !guest.email || !guest.phone) {
      return bad("Please enter your first name, last name, email and phone.");
    }
    if (!isEmail(guest.email)) return bad("That email address doesn't look right.");
    if (!isUsPhone(guest.phone)) return bad("Please enter a 10-digit phone number.");
    payload.guest = guest;
  }

  try {
    // Same submission + same choice = same key, so pressing Pay again (or coming
    // back from Stripe and pressing it again) returns the hold already made.
    const out = await createPaidBooking(payload, idempotencyKeyFor(s(body.submission_id, 100), payload as unknown as Record<string, unknown>));
    const result: PaidBookingStart = {
      token: out.token,
      hold_expires_at: out.hold_expires_at ?? null,
      test_mode: out.test_mode === true,
    };
    if (out.status === "pending_payment" && isCheckoutUrl(out.checkout_url)) {
      result.checkout_url = out.checkout_url;
    } else if (out.replayed && out.token) {
      // A repeat of a booking that is no longer waiting to be paid (paid, or the hold ran out): show its page.
      result.reservation_url = `/reserve/r/${encodeURIComponent(out.token)}`;
    } else {
      console.error("[reserve] paid booking: no usable checkout link from the Bible");
      return NextResponse.json({ error: "We couldn't start the payment. Please try again in a minute." }, { status: 502 });
    }
    return NextResponse.json(result, { headers: { "Referrer-Policy": "no-referrer" } });
  } catch (e) {
    // An unpaid hold already in this seating may carry its Stripe page (only for a proven returning guest):
    // pass it on only when it is a usable https link, the same check as a new checkout.
    if (e instanceof BibleError && e.extra.checkout_url !== undefined && !isCheckoutUrl(e.extra.checkout_url)) {
      delete e.extra.checkout_url;
    }
    return fromError(e, { req, bucket: "paid-booking" });
  }
}
