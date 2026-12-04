import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, getSession } from "@/lib/session";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getEventsData } from "@/lib/eventsdata";
import { PAGE_PANELS } from "@/lib/adminNav";
import {
  LIMITS, PUSH_TABLES_MISSING, isMissingTable, pushConfigured, safeImage, safePath,
  schedule, sendNow, sendTest, type Draft, type NotificationRow,
} from "@/lib/push";

/**
 * Admin → Notifications. GET: subscriber counts, history and the pages a
 * notification can open. POST: send now, send a test, or schedule. PATCH:
 * cancel a scheduled one. Nothing is ever sent without an admin pressing send.
 */
export const dynamic = "force-dynamic";
// A send to many devices can take a little while.
export const maxDuration = 120;

export async function GET() {
  const sb = getSupabaseAdmin();
  const [subsRes, histRes, eventsData] = await Promise.all([
    sb.from("push_subscriptions").select("platform, is_tester"),
    sb.from("push_notifications").select("*").order("created_at", { ascending: false }).limit(60),
    getEventsData().catch(() => ({ events: [], hasFutureEvents: false })),
  ]);

  const tablesReady = !isMissingTable(subsRes.error) && !isMissingTable(histRes.error);
  const byPlatform: Record<string, number> = {};
  let testers = 0;
  for (const r of subsRes.data ?? []) {
    byPlatform[r.platform] = (byPlatform[r.platform] ?? 0) + 1;
    if (r.is_tester) testers++;
  }
  const history = (histRes.data ?? []) as NotificationRow[];
  const lastSent = history.find((h) => h.status === "sent");

  const pages = [
    ...PAGE_PANELS.filter((p) => p.publicHref).map((p) => ({ label: p.label, href: p.publicHref! })),
    { label: "Giving Tree", href: "/popup/giving-tree" },
  ];
  const seen = new Set<string>();
  const events = eventsData.events
    .filter((e) => new Date(e.end ?? e.start) >= new Date(Date.now() - 86400000))
    .filter((e) => (seen.has(e.title) ? false : (seen.add(e.title), true)))
    .slice(0, 40)
    .map((e) => ({ label: e.title, href: `/events/${encodeURIComponent(String(e.id))}`, date: e.start }));

  return NextResponse.json({
    configured: pushConfigured(),
    tablesReady,
    setupError: tablesReady ? null : PUSH_TABLES_MISSING,
    subscribers: { total: (subsRes.data ?? []).length, byPlatform, testers },
    lastSentAt: lastSent?.sent_at ?? null,
    history,
    links: { pages, events },
  });
}

function readDraft(body: Record<string, unknown>): { draft?: Draft; error?: string } {
  const title = String(body.title ?? "").trim();
  const text = String(body.body ?? "").trim();
  if (!title) return { error: "Give the notification a title." };
  if (title.length > LIMITS.title) return { error: `Keep the title to ${LIMITS.title} characters.` };
  if (text.length > LIMITS.body) return { error: `Keep the message to ${LIMITS.body} characters.` };
  const url = safePath(body.url ?? "/");
  if (!url) return { error: "Pick a page on the Common Good website for the notification to open." };
  const rawImage = String(body.image_url ?? "").trim();
  const image_url = rawImage ? safeImage(rawImage) : null;
  if (rawImage && !image_url) return { error: "The picture needs to be an https:// address (pick one from the library)." };
  return { draft: { title, body: text, url, image_url } };
}

export async function POST(req: NextRequest) {
  const session = await getSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!pushConfigured()) {
    return NextResponse.json({ error: "Notification keys aren't set up on the server yet." }, { status: 500 });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  const { draft, error } = readDraft(body);
  if (!draft) return NextResponse.json({ error }, { status: 400 });
  const who = session.name || session.username;

  try {
    if (body.action === "test") {
      const r = await sendTest(draft, who);
      if (r.recipients === 0) {
        return NextResponse.json({ error: "No test devices yet. Tap “Add this device” first, on your phone." }, { status: 400 });
      }
      return NextResponse.json({ ok: true, result: r });
    }
    if (body.action === "schedule") {
      const at = new Date(String(body.send_at ?? ""));
      if (Number.isNaN(at.getTime())) return NextResponse.json({ error: "Pick a date and time to send it." }, { status: 400 });
      if (at.getTime() < Date.now() + 60_000) return NextResponse.json({ error: "Pick a time in the future (or send it now)." }, { status: 400 });
      if (at.getTime() > Date.now() + 90 * 86400000) return NextResponse.json({ error: "Schedule it within the next 90 days." }, { status: 400 });
      const row = await schedule(draft, at, who);
      return NextResponse.json({ ok: true, scheduled: row });
    }
    if (body.action === "send") {
      const r = await sendNow(draft, who);
      return NextResponse.json({ ok: true, result: r });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    console.error("[admin/notifications] POST", e);
    return NextResponse.json({ error: isMissingTable(err) ? PUSH_TABLES_MISSING : err.message || "Sending failed." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (body.action !== "cancel" || typeof body.id !== "string") {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
  const { data, error } = await getSupabaseAdmin()
    .from("push_notifications")
    .update({ status: "cancelled" })
    .eq("id", body.id)
    .eq("status", "scheduled")
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "That notification has already gone out or was cancelled." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
