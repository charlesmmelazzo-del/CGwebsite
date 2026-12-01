import { NextResponse, type NextRequest } from "next/server";
import * as B from "@/lib/reserve/bible";
import { guard, fromError, notFound } from "@/lib/reserve/route";
import { isWaitlistToken } from "@/lib/reserve/format";

export const dynamic = "force-dynamic";

const ACTIONS = ["leave", "accept", "decline"] as const;
type Action = (typeof ACTIONS)[number];

/** POST /api/reserve/waitlist/:token/(leave|accept|decline) — from the link in the guest's waitlist emails. */
export async function POST(req: NextRequest, { params }: { params: { token: string; action: string } }) {
  const action = params.action as Action;
  if (!ACTIONS.includes(action)) return notFound();
  const stop = await guard(req, "guest-action", "existing");
  if (stop) return stop;
  if (!isWaitlistToken(params.token)) {
    return NextResponse.json({ error: "We couldn't find that waitlist entry. Check the link in your email, or message us." }, { status: 404 });
  }
  try {
    switch (action) {
      case "leave":
        return NextResponse.json(await B.leaveWaitlist(params.token));
      case "decline":
        return NextResponse.json(await B.declineWaitlistOffer(params.token));
      case "accept": {
        // The new reservation's page; its token reaches only the guest who holds the waitlist link.
        const out = await B.acceptWaitlistOffer(params.token);
        return NextResponse.json(
          { status: out.status, reservation_url: `/reserve/r/${encodeURIComponent(out.token)}` },
          { headers: { "Referrer-Policy": "no-referrer" } },
        );
      }
    }
  } catch (e) {
    return fromError(e, { req, bucket: "guest-action" });
  }
}
