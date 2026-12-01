import { NextResponse, type NextRequest } from "next/server";
import { joinWaitlist, type WaitlistJoinBody } from "@/lib/reserve/bible";
import { guard, fromError, readJson, bad, looksLikeBot, silentOk, intParam, DATE_RE, TIME_RE } from "@/lib/reserve/route";
import { isEmail, isUsPhone, isWebsiteEventId, phoneDigits } from "@/lib/reserve/format";
import type { NewGuest, WaitlistJoinResult } from "@/lib/reserve/types";

export const dynamic = "force-dynamic";

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * POST /api/reserve/waitlist — join the waitlist for a paid event seating
 * (kind "event") or for a date and range of start times (kind "regular").
 * The Bible emails the guest a link to their waitlist page; the token is not
 * passed to the browser.
 */
export async function POST(req: NextRequest) {
  const stop = await guard(req, "waitlist");
  if (stop) return stop;
  const body = await readJson(req);
  if (looksLikeBot(body)) return silentOk();
  // (A refused regular entry comes back as 409 { error, reason, waitlist: false }: the guest sees the Bible's sentence.)

  const party_size = intParam(body.party_size, 1, 100);
  if (party_size === null) return bad("Pick how many guests.");

  let who: { guest: NewGuest } | { lookup_token: string };
  const lookup = s(body.lookup_token, 2000);
  if (lookup) {
    who = { lookup_token: lookup };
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
    who = { guest };
  }

  let payload: WaitlistJoinBody;
  if (body.kind === "event") {
    const website_event_id = s(body.website_event_id, 100);
    const seating_id = intParam(body.seating_id, 1, Number.MAX_SAFE_INTEGER);
    const want = body.want === "ga" || body.want === "table" ? body.want : "either";
    if (!isWebsiteEventId(website_event_id)) return bad("Pick an event.");
    if (seating_id === null) return bad("Pick a seating.");
    payload = { kind: "event", website_event_id, seating_id, want, party_size, ...who };
  } else if (body.kind === "regular") {
    const date = s(body.date, 10);
    const time_from = s(body.time_from, 5);
    const time_to = s(body.time_to, 5);
    if (!DATE_RE.test(date)) return bad("Pick a date.");
    if (!TIME_RE.test(time_from) || !TIME_RE.test(time_to)) return bad("Pick the earliest and latest start times that work for you.");
    if (time_to < time_from) return bad("The latest start must be after the earliest.");
    payload = { kind: "regular", date, time_from, time_to, party_size, ...who };
  } else {
    return bad("Something went wrong. Please try again.");
  }

  try {
    const out = await joinWaitlist(payload);
    const result: WaitlistJoinResult = {
      ok: true,
      status: (out.status as WaitlistJoinResult["status"]) || "waiting",
      replayed: out.replayed === true,
      test_mode: out.test_mode === true,
      ...(out.replayed && typeof out.message === "string" && out.message ? { message: out.message } : {}),
    };
    return NextResponse.json(result);
  } catch (e) {
    return fromError(e, { req, bucket: "waitlist" });
  }
}
