import { NextResponse, type NextRequest } from "next/server";
import { getWaitlist } from "@/lib/reserve/bible";
import { guard, fromError } from "@/lib/reserve/route";
import { isWaitlistToken } from "@/lib/reserve/format";

export const dynamic = "force-dynamic";

const WAITLIST_NOT_FOUND = "We couldn't find that waitlist entry. Check the link in your email, or message us.";

/** GET /api/reserve/waitlist/:token — the guest's own waitlist entry (works even while new bookings are switched off). */
export async function GET(req: NextRequest, { params }: { params: { token: string } }) {
  const stop = await guard(req, "read", "existing");
  if (stop) return stop;
  if (!isWaitlistToken(params.token)) return NextResponse.json({ error: WAITLIST_NOT_FOUND }, { status: 404 });
  try {
    return NextResponse.json(await getWaitlist(params.token), { headers: { "Referrer-Policy": "no-referrer" } });
  } catch (e) {
    return fromError(e, { req, bucket: "read" });
  }
}
