import { NextResponse, type NextRequest } from "next/server";
import { getAvailability } from "@/lib/reserve/bible";
import { guard, fromError, bad, intParam, DATE_RE, TIME_RE } from "@/lib/reserve/route";

export const dynamic = "force-dynamic";

/**
 * GET /api/reserve/availability?date=YYYY-MM-DD&party=N[&from=HH:MM&to=HH:MM]
 * Why a date (or a range of start times) can't be booked, and whether the
 * regular waitlist is offered there. The Bible decides; only "full" has one.
 */
export async function GET(req: NextRequest) {
  const stop = await guard(req, "read");
  if (stop) return stop;
  const sp = req.nextUrl.searchParams;
  const date = sp.get("date") ?? "";
  const party = intParam(sp.get("party"), 1, 500);
  const from = sp.get("from") ?? "";
  const to = sp.get("to") ?? "";
  if (!DATE_RE.test(date)) return bad("Pick a date.");
  if (party === null) return bad("Pick a party size.");
  if ((from || to) && (!TIME_RE.test(from) || !TIME_RE.test(to))) return bad("Pick a time range.");
  try {
    return NextResponse.json(await getAvailability(date, party, from ? { time_from: from, time_to: to } : undefined));
  } catch (e) {
    return fromError(e, { req, bucket: "read" });
  }
}
