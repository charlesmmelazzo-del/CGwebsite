// ─── Website push notifications (server side) ────────────────────────────────
//
// Guests opt in from the prompt on the public site (src/components/notify/);
// their browser's push address is stored in push_subscriptions. Admins write
// every notification by hand on /admin/notifications — nothing here ever sends
// on its own except a notification an admin scheduled, which the minute timer
// in src/instrumentation.ts hands to sendDueNotifications() once it's due.
//
// Keys: VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (Railway variables). The public
// key goes to browsers through /api/push/key; the private key never leaves
// the server. See db/push-notifications.sql for the tables.

import "server-only";
import webpush from "web-push";
import { getSupabaseAdmin } from "@/lib/supabase";

export const PUSH_TABLES_MISSING =
  "The notifications tables don't exist yet. Run db/push-notifications.sql in Supabase.";

/** Postgres "relation does not exist" — the SQL file hasn't been run. */
export function isMissingTable(err: { code?: string; message?: string } | null | undefined): boolean {
  return !!err && (err.code === "42P01" || err.code === "PGRST205" || /does not exist|schema cache/i.test(err.message ?? ""));
}

export function vapidPublicKey(): string {
  return process.env.VAPID_PUBLIC_KEY ?? "";
}

let configured = false;
function configure(): boolean {
  if (configured) return true;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:cheers@cgcocktails.com", pub, priv);
  configured = true;
  return true;
}

export function pushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

// ── Validation shared by the subscribe and admin routes ───────────────────────

export const LIMITS = { title: 60, body: 180 } as const;

/** A path on this site ("/events", "/events/12?x=1"), or null. Never another site. */
export function safePath(input: unknown): string | null {
  const s = String(input ?? "").trim();
  if (!s.startsWith("/") || s.startsWith("//") || s.includes("\\") || s.length > 300) return null;
  if (/[\s<>"']/.test(s)) return null;
  return s;
}

/** An https picture address (the content library hands out Supabase URLs), or null. */
export function safeImage(input: unknown): string | null {
  const s = String(input ?? "").trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && s.length <= 1000 ? s : null;
  } catch {
    return null;
  }
}

const PLATFORMS = ["iPhone", "iPad", "Android", "Mac", "Windows", "Other"] as const;
export function cleanPlatform(input: unknown): string {
  const s = String(input ?? "");
  return (PLATFORMS as readonly string[]).includes(s) ? s : "Other";
}

// ── Subscriptions ─────────────────────────────────────────────────────────────

export interface IncomingSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export function parseSubscription(input: unknown): IncomingSubscription | null {
  const s = input as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (!s || typeof s.endpoint !== "string" || !s.keys) return null;
  const { p256dh, auth } = s.keys;
  if (typeof p256dh !== "string" || typeof auth !== "string") return null;
  let url: URL;
  try { url = new URL(s.endpoint); } catch { return null; }
  if (url.protocol !== "https:" || s.endpoint.length > 1000 || p256dh.length > 200 || auth.length > 100) return null;
  return { endpoint: s.endpoint, keys: { p256dh, auth } };
}

export async function saveSubscription(sub: IncomingSubscription, platform: string, tester?: boolean) {
  const sb = getSupabaseAdmin();
  const row: Record<string, unknown> = {
    endpoint: sub.endpoint,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
    platform,
    last_seen_at: new Date().toISOString(),
  };
  if (tester !== undefined) row.is_tester = tester;
  return sb.from("push_subscriptions").upsert(row, { onConflict: "endpoint" });
}

export async function removeSubscription(endpoint: string) {
  return getSupabaseAdmin().from("push_subscriptions").delete().eq("endpoint", endpoint);
}

// ── Sending ───────────────────────────────────────────────────────────────────

interface SubRow { id: string; endpoint: string; p256dh: string; auth: string }

export interface NotificationRow {
  id: string;
  title: string;
  body: string;
  image_url: string | null;
  url: string;
  status: string;
  send_at: string;
  sent_at: string | null;
  created_by: string | null;
  recipients: number;
  delivered: number;
  failed: number;
  clicks: number;
  created_at: string;
}

async function allSubscriptions(testersOnly: boolean): Promise<SubRow[]> {
  const sb = getSupabaseAdmin();
  const out: SubRow[] = [];
  // Page through in 1,000s (PostgREST's default cap).
  for (let from = 0; ; from += 1000) {
    let q = sb.from("push_subscriptions").select("id, endpoint, p256dh, auth").order("created_at").range(from, from + 999);
    if (testersOnly) q = q.eq("is_tester", true);
    const { data, error } = await q;
    if (error) throw error;
    out.push(...((data ?? []) as SubRow[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/**
 * Push one notification to every subscriber (or, for a test, to the devices
 * marked as test devices). Gone subscriptions (the guest turned notifications
 * off, or the browser dropped them) are deleted as we find them.
 */
async function deliver(n: Pick<NotificationRow, "id" | "title" | "body" | "image_url" | "url">, testersOnly: boolean) {
  if (!configure()) throw new Error("Notification keys aren't set up on the server (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).");
  const subs = await allSubscriptions(testersOnly);
  const payload = JSON.stringify({
    id: n.id,
    title: n.title,
    body: n.body,
    image: n.image_url || undefined,
    url: n.url,
  });

  let delivered = 0;
  let failed = 0;
  const gone: string[] = [];
  const CONCURRENCY = 20;
  let i = 0;
  async function worker() {
    while (i < subs.length) {
      const s = subs[i++];
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          // Keep trying for up to a day if the phone is off; "high" so it shows promptly.
          { TTL: 24 * 60 * 60, urgency: "high", topic: undefined }
        );
        delivered++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(s.id);
        else failed++;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, subs.length) }, worker));

  if (gone.length) {
    const sb = getSupabaseAdmin();
    for (let k = 0; k < gone.length; k += 200) {
      await sb.from("push_subscriptions").delete().in("id", gone.slice(k, k + 200));
    }
  }
  return { recipients: subs.length, delivered, failed, removed: gone.length };
}

/** Send a notification row that has been claimed (status "sending"). */
async function sendClaimed(n: NotificationRow, testersOnly = false) {
  const sb = getSupabaseAdmin();
  try {
    const r = await deliver(n, testersOnly);
    await sb
      .from("push_notifications")
      .update({
        status: testersOnly ? "test" : "sent",
        sent_at: new Date().toISOString(),
        recipients: r.recipients,
        delivered: r.delivered,
        failed: r.failed + r.removed,
      })
      .eq("id", n.id);
    return r;
  } catch (e) {
    await sb.from("push_notifications").update({ status: testersOnly ? "test" : "failed" }).eq("id", n.id);
    throw e;
  }
}

/** Atomically move one row from "scheduled" to "sending"; null if someone else got it first. */
async function claim(id: string): Promise<NotificationRow | null> {
  const { data } = await getSupabaseAdmin()
    .from("push_notifications")
    .update({ status: "sending" })
    .eq("id", id)
    .eq("status", "scheduled")
    .select("*")
    .maybeSingle();
  return (data as NotificationRow | null) ?? null;
}

export interface Draft {
  title: string;
  body: string;
  image_url: string | null;
  url: string;
}

/** Send now, to everyone. */
export async function sendNow(d: Draft, createdBy: string) {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("push_notifications")
    .insert({ ...d, status: "scheduled", send_at: new Date().toISOString(), created_by: createdBy })
    .select("*")
    .single();
  if (error) throw error;
  const claimed = await claim((data as NotificationRow).id);
  if (!claimed) throw new Error("This notification was already being sent.");
  const r = await sendClaimed(claimed);
  return { id: claimed.id, ...r };
}

/** Send to test devices only. Kept in history as a "test" row (not counted as a real send). */
export async function sendTest(d: Draft, createdBy: string) {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("push_notifications")
    .insert({ ...d, status: "sending", send_at: new Date().toISOString(), created_by: createdBy })
    .select("*")
    .single();
  if (error) throw error;
  const r = await sendClaimed(data as NotificationRow, true);
  return { id: (data as NotificationRow).id, ...r };
}

export async function schedule(d: Draft, sendAt: Date, createdBy: string) {
  const { data, error } = await getSupabaseAdmin()
    .from("push_notifications")
    .insert({ ...d, status: "scheduled", send_at: sendAt.toISOString(), created_by: createdBy })
    .select("*")
    .single();
  if (error) throw error;
  return data as NotificationRow;
}

/** Called every minute by src/instrumentation.ts: sends whatever scheduled notification is due. */
export async function sendDueNotifications(): Promise<number> {
  if (!pushConfigured()) return 0;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("push_notifications")
    .select("id")
    .eq("status", "scheduled")
    .lte("send_at", new Date().toISOString())
    .order("send_at")
    .limit(5);
  if (error) {
    if (!isMissingTable(error)) console.error("[push] due check failed", error);
    return 0;
  }
  let sent = 0;
  for (const row of data ?? []) {
    const n = await claim(row.id);
    if (!n) continue;
    try {
      await sendClaimed(n);
      sent++;
    } catch (e) {
      console.error("[push] scheduled send failed", row.id, e);
    }
  }
  return sent;
}

export async function recordClick(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await getSupabaseAdmin().rpc("push_notification_click", { nid: id });
}
