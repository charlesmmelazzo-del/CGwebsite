import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getIp } from "@/lib/popup/access";
import { recordClick } from "@/lib/push";

/** The service worker reports a tap on a notification, for the admin's "tapped" count. */
export async function POST(req: NextRequest) {
  const limit = checkRateLimit(`push-click:${getIp(req)}`, 60, 60 * 60 * 1000);
  if (limit.blocked) return NextResponse.json({ ok: true });
  try {
    const body = await req.json();
    if (typeof body.id === "string") await recordClick(body.id);
  } catch { /* ignore */ }
  return NextResponse.json({ ok: true });
}
