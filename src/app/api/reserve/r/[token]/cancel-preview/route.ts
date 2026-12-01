import { NextResponse, type NextRequest } from "next/server";
import { getCancelPreview } from "@/lib/reserve/bible";
import { guard, fromError, badToken } from "@/lib/reserve/route";

export const dynamic = "force-dynamic";

/** GET /api/reserve/r/:token/cancel-preview — paid bookings: what cancelling would refund and keep, right now. */
export async function GET(req: NextRequest, { params }: { params: { token: string } }) {
  const stop = (await guard(req, "read", "existing")) ?? badToken(params.token);
  if (stop) return stop;
  try {
    return NextResponse.json(await getCancelPreview(params.token), { headers: { "Referrer-Policy": "no-referrer" } });
  } catch (e) {
    return fromError(e, { req, bucket: "read" });
  }
}
