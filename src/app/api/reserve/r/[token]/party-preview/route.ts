import { NextResponse, type NextRequest } from "next/server";
import { getPartyPreview } from "@/lib/reserve/bible";
import { guard, fromError, badToken, bad, intParam } from "@/lib/reserve/route";

export const dynamic = "force-dynamic";

/** GET /api/reserve/r/:token/party-preview?party=N — paid bookings: what a smaller party would refund, and whether the table is lost. */
export async function GET(req: NextRequest, { params }: { params: { token: string } }) {
  const stop = (await guard(req, "read", "existing")) ?? badToken(params.token);
  if (stop) return stop;
  const size = intParam(req.nextUrl.searchParams.get("party"), 1, 100);
  if (size === null) return bad("Pick a party size.");
  try {
    return NextResponse.json(await getPartyPreview(params.token, size), { headers: { "Referrer-Policy": "no-referrer" } });
  } catch (e) {
    return fromError(e, { req, bucket: "read" });
  }
}
