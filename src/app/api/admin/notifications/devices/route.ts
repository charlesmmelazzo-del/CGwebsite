import { NextRequest, NextResponse } from "next/server";
import { cleanPlatform, isMissingTable, parseSubscription, PUSH_TABLES_MISSING, saveSubscription } from "@/lib/push";

/**
 * An admin's own phone or computer joining as a TEST device: it gets
 * "Send test to my devices" sends (and, like any subscriber, real sends too).
 */
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const sub = parseSubscription(body.subscription);
  if (!sub) return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });
  const { error } = await saveSubscription(sub, cleanPlatform(body.platform), true);
  if (error) {
    return NextResponse.json({ error: isMissingTable(error) ? PUSH_TABLES_MISSING : error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
