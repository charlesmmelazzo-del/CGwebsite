import { NextResponse } from "next/server";
import { vapidPublicKey } from "@/lib/push";

/** The PUBLIC web-push key browsers subscribe with (not a secret). Empty when notifications aren't set up. */
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ publicKey: vapidPublicKey() }, { headers: { "Cache-Control": "no-store" } });
}
