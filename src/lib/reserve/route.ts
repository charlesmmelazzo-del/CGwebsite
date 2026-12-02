import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { reserveEnabled } from "./enabled";
import { BibleError, UNAVAILABLE_MESSAGE } from "./bible";
import { getIp, isRateLimited, refundRateLimit, type BucketName } from "@/lib/rateLimit";
import { isToken } from "./format";

/** Shared plumbing for the /api/reserve/* proxy routes. */

export const RATE_LIMIT_MESSAGE = "You've tried that a lot in a short time. Please wait a bit, or call us.";

export function notFound() {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

/**
 * Feature switch + rate limit. Returns a response to send instead, or null to carry on.
 */
export async function guard(
  req: NextRequest,
  bucket: BucketName,
  /** "existing": a route a guest's own reservation link depends on — these keep working while new bookings are switched off. */
  scope: "booking" | "existing" = "booking",
): Promise<NextResponse | null> {
  if (scope === "booking" && !(await reserveEnabled())) return notFound();
  if (isRateLimited(bucket, getIp(req))) {
    return NextResponse.json({ error: RATE_LIMIT_MESSAGE }, { status: 429 });
  }
  return null;
}

/** Validate a reservation token before it ever reaches the Bible. */
export function badToken(token: string): NextResponse | null {
  if (!isToken(token)) {
    return NextResponse.json(
      { error: "We couldn't find that reservation. Check the link in your email, or call us." },
      { status: 404 },
    );
  }
  return null;
}

/**
 * Extra fields from a Bible error the browser may see: party options (regular
 * reservations), and for paid events the sold-out / waitlist flags and the
 * smaller-party preview. Nothing else the Bible sends with an error is passed on.
 */
const PASS_EXTRA = [
  "sold_out", "remaining", "waitlist", "taken", "needs_confirmation", "preview",
  // A second booking in the same seating: an unpaid hold (with its Stripe checkout_url when the guest proved who they are,
  // checked by the paid-bookings route before it gets here) or a paid one.
  "pending_hold", "checkout_url", "hold_expires_at", "already_booked",
  // A test-site booking while the event's "Allow test bookings" is off (403).
  "test_bookings_allowed",
  // Regular waitlist refused: why ("available", "closed", …).
  "reason",
  // Releasing an unpaid hold refused: why ("paid", "hold_expired", "payment_completed", …).
  "code",
] as const;

/**
 * Pass the Bible's friendly message (and only that, plus the extras above) back to the browser.
 * With `limit`, a call that never got an answer from the Bible gives the guest's rate-limit hit back.
 */
export function fromError(e: unknown, limit?: { req: NextRequest; bucket: BucketName }): NextResponse {
  if (limit && e instanceof BibleError && !e.reached) refundRateLimit(limit.bucket, getIp(limit.req));
  if (e instanceof BibleError) {
    const body: Record<string, unknown> = { error: e.message };
    if (Array.isArray(e.extra.options)) body.options = e.extra.options;
    for (const k of PASS_EXTRA) if (e.extra[k] !== undefined) body[k] = e.extra[k];
    return NextResponse.json(body, { status: e.status });
  }
  console.error("[reserve]", e instanceof Error ? e.message : e);
  return NextResponse.json({ error: UNAVAILABLE_MESSAGE }, { status: 503 });
}

export async function readJson(req: NextRequest): Promise<Record<string, unknown>> {
  try {
    const raw = await req.text();
    if (raw.length > 20_000) return {};
    const v = JSON.parse(raw || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

export function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** Silent drop for bots: looks like success, does nothing. */
export function silentOk() {
  return NextResponse.json({ ok: true });
}

/** Honeypot filled in, or the form submitted faster than a person could. */
export function looksLikeBot(body: Record<string, unknown>): boolean {
  if (typeof body.company === "string" && body.company.trim() !== "") return true;
  const rendered = Number(body.rendered_at);
  if (!Number.isFinite(rendered) || rendered <= 0) return true;
  return Date.now() - rendered < 3000;
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^\d{2}:\d{2}$/;

export function intParam(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}
