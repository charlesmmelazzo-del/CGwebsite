import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getIp } from "@/lib/popup/access";
import { cleanPlatform, isMissingTable, parseSubscription, removeSubscription, saveSubscription } from "@/lib/push";

/**
 * A guest's browser turning website notifications on (POST) or off (DELETE).
 * Sending the same subscription again just refreshes it.
 */
export async function POST(req: NextRequest) {
  const limit = checkRateLimit(`push-subscribe:${getIp(req)}`, 30, 60 * 60 * 1000);
  if (limit.blocked) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  const sub = parseSubscription(body.subscription);
  if (!sub) return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });

  const { error } = await saveSubscription(sub, cleanPlatform(body.platform));
  if (error) {
    console.error("[push] subscribe failed", error);
    return NextResponse.json(
      { error: isMissingTable(error) ? "Notifications aren't ready yet." : "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  if (endpoint) await removeSubscription(endpoint);
  return NextResponse.json({ ok: true });
}
