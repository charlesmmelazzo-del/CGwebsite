"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bell, Send, Clock, Loader2, Smartphone, FlaskConical, RotateCcw, XCircle, AlertTriangle, CheckCircle2,
} from "lucide-react";
import ImagePicker from "@/components/ui/ImagePicker";
import { turnOn } from "@/components/notify/pushClient";

type Row = {
  id: string; title: string; body: string; image_url: string | null; url: string; status: string;
  send_at: string; sent_at: string | null; created_by: string | null;
  recipients: number; delivered: number; failed: number; clicks: number; created_at: string;
};
type LinkOpt = { label: string; href: string; date?: string };
type Data = {
  configured: boolean;
  tablesReady: boolean;
  setupError: string | null;
  subscribers: { total: number; byPlatform: Record<string, number>; testers: number };
  lastSentAt: string | null;
  history: Row[];
  links: { pages: LinkOpt[]; events: LinkOpt[] };
};

const TITLE_MAX = 60;
const BODY_MAX = 180;
const COOLDOWN_HOURS = 48;

function fmt(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
function hoursSince(iso: string) {
  return (Date.now() - new Date(iso).getTime()) / 3600000;
}
function agoText(iso: string) {
  const h = hoursSince(iso);
  if (h < 1) return "less than an hour ago";
  if (h < 24) return `${Math.round(h)} hour${Math.round(h) === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}
/** "2026-12-05T16:00" in the admin's own time zone, an hour from now on the hour. */
function defaultScheduleValue() {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminNotificationsPage() {
  return (
    <Suspense fallback={null}>
      <NotificationsAdmin />
    </Suspense>
  );
}

function NotificationsAdmin() {
  const params = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState("");

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [image, setImage] = useState("");
  const [url, setUrl] = useState(params.get("link") || "/events");
  const [customUrl, setCustomUrl] = useState(false);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [sendAt, setSendAt] = useState(defaultScheduleValue());

  const [busy, setBusy] = useState<"" | "send" | "test" | "device">("");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications", { cache: "no-store" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not load notifications.");
      setData(d);
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load notifications.");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const allLinks = useMemo(() => [...(data?.links.pages ?? []), ...(data?.links.events ?? [])], [data]);
  const linkLabel = allLinks.find((l) => l.href === url)?.label ?? url;
  useEffect(() => {
    // A link that isn't in the list (e.g. passed in ?link=) shows in the custom box.
    if (data && !allLinks.some((l) => l.href === url)) setCustomUrl(true);
  }, [data, allLinks, url]);

  const total = data?.subscribers.total ?? 0;
  const recent = data?.lastSentAt && hoursSince(data.lastSentAt) < COOLDOWN_HOURS ? data.lastSentAt : null;
  const scheduled = (data?.history ?? []).filter((h) => h.status === "scheduled");
  const ready = !!data?.configured && !!data?.tablesReady;

  async function post(action: "send" | "test" | "schedule") {
    setMsg(null);
    setBusy(action === "test" ? "test" : "send");
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action, title, body, image_url: image, url,
          send_at: action === "schedule" ? new Date(sendAt).toISOString() : undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Something went wrong.");
      if (action === "test") {
        setMsg({ kind: "ok", text: `Test sent to ${d.result.delivered} of your test device${d.result.recipients === 1 ? "" : "s"}. Check your phone.` });
      } else if (action === "schedule") {
        setMsg({ kind: "ok", text: `Scheduled for ${fmt(d.scheduled.send_at)}. You can cancel it below until then.` });
        setTitle(""); setBody(""); setImage("");
      } else {
        setMsg({ kind: "ok", text: `Sent! It reached ${d.result.delivered} of ${d.result.recipients} device${d.result.recipients === 1 ? "" : "s"}.` });
        setTitle(""); setBody(""); setImage("");
      }
      load();
    } catch (e) {
      setMsg({ kind: "err", text: e instanceof Error ? e.message : "Something went wrong." });
    } finally {
      setBusy("");
      setConfirming(false);
    }
  }

  async function addDevice() {
    setMsg(null);
    setBusy("device");
    const r = await turnOn({ tester: true });
    setBusy("");
    if (r.state === "on") {
      setMsg({ kind: "ok", text: "This device is now a test device. “Send test” notifications will come here." });
      load();
    } else if (r.state === "needs-install" || r.state === "in-app") {
      setMsg({ kind: "err", text: "iPhones and iPads can't get website notifications from a browser tab (Apple only allows it for Home Screen apps, like Passport). Add an Android phone or a computer (Chrome, Edge, Firefox or Mac Safari) as your test device." });
    } else if (r.state === "blocked") {
      setMsg({ kind: "err", text: "This browser is blocking notifications from the site. Allow them in the browser's site settings and try again." });
    } else {
      setMsg({ kind: "err", text: r.error || "This browser can't receive notifications." });
    }
  }

  async function cancel(id: string) {
    const res = await fetch("/api/admin/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", id }),
    });
    const d = await res.json().catch(() => ({}));
    setMsg(res.ok ? { kind: "ok", text: "Cancelled. It won't be sent." } : { kind: "err", text: d.error || "Couldn't cancel it." });
    load();
  }

  function reuse(r: Row) {
    setTitle(r.title); setBody(r.body); setImage(r.image_url ?? ""); setUrl(r.url);
    setCustomUrl(!allLinks.some((l) => l.href === r.url));
    window.scrollTo({ top: 0, behavior: "smooth" });
    document.querySelector("#cg-notif-compose")?.scrollIntoView({ behavior: "smooth" });
  }

  const canSend = ready && title.trim().length > 0 && !busy;

  return (
    <div className="max-w-6xl">
      <header className="mb-6">
        <h1 className="text-lg text-gray-800">Send a notification</h1>
        <p className="mt-1 text-xs text-gray-400 leading-relaxed max-w-2xl">
          Write it, pick the page it opens, and send it to everyone who turned on notifications from the website.
          Nothing goes out on its own, so post as many events as you like first, then send one notification about them.
        </p>
      </header>

      {loadError && <p className="mb-4 text-sm text-red-600">{loadError}</p>}

      {data && !ready && (
        <div className="mb-6 flex items-start gap-3 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <div>
            {!data.tablesReady && <p>{data.setupError}</p>}
            {!data.configured && <p>Notification keys (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY) aren&apos;t set on the server yet.</p>}
          </div>
        </div>
      )}

      {/* Subscribers */}
      <section className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="border border-gray-200 bg-white px-5 py-4">
          <p className="text-[10px] tracking-widest uppercase text-gray-400">Subscribers</p>
          <p className="mt-1 text-3xl text-gray-800" style={{ fontFamily: "var(--font-display)" }}>{data ? total : "…"}</p>
          <p className="mt-1 text-[11px] text-gray-400">
            {data && total > 0
              ? Object.entries(data.subscribers.byPlatform).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join(" · ")
              : "devices with notifications on"}
          </p>
        </div>
        <div className="border border-gray-200 bg-white px-5 py-4">
          <p className="text-[10px] tracking-widest uppercase text-gray-400">Last sent</p>
          <p className="mt-1 text-sm text-gray-700">{data?.lastSentAt ? fmt(data.lastSentAt) : "Nothing yet"}</p>
          <p className="mt-1 text-[11px] text-gray-400">{data?.lastSentAt ? agoText(data.lastSentAt) : "Your first one will show here"}</p>
        </div>
        <div className="border border-gray-200 bg-white px-5 py-4">
          <p className="text-[10px] tracking-widest uppercase text-gray-400">Test devices</p>
          <p className="mt-1 text-sm text-gray-700">{data ? `${data.subscribers.testers} device${data.subscribers.testers === 1 ? "" : "s"}` : "…"}</p>
          <button
            onClick={addDevice}
            disabled={!ready || busy === "device"}
            className="mt-2 inline-flex items-center gap-1.5 text-[11px] tracking-widest uppercase text-[#C97D5A] hover:text-[#b86d4a] disabled:opacity-40"
          >
            {busy === "device" ? <Loader2 size={12} className="animate-spin" /> : <Smartphone size={12} />}
            Add this device
          </button>
        </div>
      </section>

      {msg && (
        <div className={`mb-5 flex items-start gap-2 px-4 py-3 text-sm border ${msg.kind === "ok" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"}`}>
          {msg.kind === "ok" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
          <p>{msg.text}</p>
        </div>
      )}

      {/* Composer + preview */}
      <section id="cg-notif-compose" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="border border-gray-200 bg-white p-5 space-y-5">
          <Field label="Title" count={`${title.length}/${TITLE_MAX}`}>
            <input
              value={title}
              maxLength={TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="A whole new batch of events"
              className="w-full border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:border-gray-400"
            />
          </Field>

          <Field label="Message" count={`${body.length}/${BODY_MAX}`}>
            <textarea
              value={body}
              maxLength={BODY_MAX}
              rows={3}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Cocktail classes, tastings and more just went up. Tap to see what's on and grab a spot."
              className="w-full border border-gray-200 px-3 py-2 text-sm leading-relaxed resize-none focus:outline-none focus:border-gray-400"
            />
          </Field>

          <Field label="When tapped, open">
            {!customUrl ? (
              <select
                value={url}
                onChange={(e) => (e.target.value === "__custom" ? setCustomUrl(true) : setUrl(e.target.value))}
                className="w-full border border-gray-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-gray-400"
              >
                <optgroup label="Pages">
                  {(data?.links.pages ?? []).map((l) => <option key={l.href} value={l.href}>{l.label} ({l.href})</option>)}
                </optgroup>
                {(data?.links.events.length ?? 0) > 0 && (
                  <optgroup label="A specific upcoming event">
                    {data!.links.events.map((l) => (
                      <option key={l.href} value={l.href}>
                        {l.label}{l.date ? ` · ${new Date(l.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="__custom">Another page (type the address)…</option>
              </select>
            ) : (
              <div className="flex gap-2">
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="/events"
                  className="flex-1 border border-gray-200 px-3 py-2 text-sm font-mono focus:outline-none focus:border-gray-400"
                />
                <button onClick={() => { setCustomUrl(false); setUrl("/events"); }} className="px-3 text-xs text-gray-500 hover:text-gray-800 border border-gray-200">
                  Pick from list
                </button>
              </div>
            )}
            <p className="mt-1 text-[11px] text-gray-400">A page on the Common Good website, starting with “/”.</p>
          </Field>

          <div>
            <ImagePicker label="Picture (optional)" value={image} onChange={setImage} />
            <p className="mt-1 text-[11px] text-gray-400 leading-relaxed">
              Android phones and computers show the picture large. (iPhone guests get the email list instead of website notifications.)
            </p>
          </div>

          <Field label="When">
            <div className="flex flex-wrap items-center gap-4 text-sm text-gray-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="radio" checked={when === "now"} onChange={() => setWhen("now")} /> Send now
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="radio" checked={when === "later"} onChange={() => setWhen("later")} /> Schedule
              </label>
              {when === "later" && (
                <input
                  type="datetime-local"
                  value={sendAt}
                  onChange={(e) => setSendAt(e.target.value)}
                  className="border border-gray-200 px-2 py-1.5 text-sm focus:outline-none focus:border-gray-400"
                />
              )}
            </div>
          </Field>

          {recent && (
            <div className="flex items-start gap-2 border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <p>You sent one {agoText(recent)}. Guests tune out (or turn notifications off) when they hear from us too often, so make sure this one is worth it.</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={() => post("test")}
              disabled={!canSend}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-gray-300 text-gray-700 text-xs tracking-wider uppercase hover:border-gray-500 disabled:opacity-40"
            >
              {busy === "test" ? <Loader2 size={14} className="animate-spin" /> : <FlaskConical size={14} />}
              Send test to my devices
            </button>
            <button
              onClick={() => (when === "later" ? post("schedule") : setConfirming(true))}
              disabled={!canSend}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C97D5A] text-white text-xs tracking-wider uppercase hover:bg-[#b86d4a] disabled:opacity-40"
            >
              {busy === "send" ? <Loader2 size={14} className="animate-spin" /> : when === "later" ? <Clock size={14} /> : <Send size={14} />}
              {when === "later" ? "Schedule" : `Send to ${total} subscriber${total === 1 ? "" : "s"}`}
            </button>
          </div>

          {confirming && (
            <div className="border border-gray-300 bg-gray-50 p-4">
              <p className="text-sm text-gray-800">
                Send &ldquo;{title}&rdquo; to {total} device{total === 1 ? "" : "s"} now?
              </p>
              <p className="mt-1 text-xs text-gray-500">It opens {linkLabel}. Once it&apos;s sent it can&apos;t be taken back.</p>
              <div className="mt-3 flex gap-2">
                <button onClick={() => post("send")} disabled={!!busy} className="inline-flex items-center gap-2 px-4 py-2 bg-gray-800 text-white text-xs tracking-wider uppercase hover:bg-gray-700 disabled:opacity-50">
                  {busy === "send" && <Loader2 size={13} className="animate-spin" />} Yes, send it
                </button>
                <button onClick={() => setConfirming(false)} className="px-4 py-2 text-xs tracking-wider uppercase text-gray-500 hover:text-gray-800">Not yet</button>
              </div>
            </div>
          )}
        </div>

        <Preview title={title} body={body} image={image} />
      </section>

      {/* Scheduled */}
      {scheduled.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-[11px] tracking-widest uppercase text-gray-400">Scheduled</h2>
          <div className="border border-gray-200 bg-white divide-y divide-gray-100">
            {scheduled.map((r) => (
              <div key={r.id} className="flex items-center gap-4 px-4 py-3">
                <Clock size={15} className="text-[#C97D5A] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-gray-800 truncate">{r.title}</p>
                  <p className="text-xs text-gray-400 truncate">{fmt(r.send_at)} · opens {r.url}</p>
                </div>
                <button onClick={() => cancel(r.id)} className="inline-flex items-center gap-1.5 text-[11px] tracking-widest uppercase text-gray-400 hover:text-red-600">
                  <XCircle size={13} /> Cancel
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* History */}
      <section className="mt-8">
        <h2 className="mb-3 text-[11px] tracking-widest uppercase text-gray-400">History</h2>
        {!data ? (
          <div className="flex items-center gap-2 text-sm text-gray-400 py-6"><Loader2 size={16} className="animate-spin" /> Loading…</div>
        ) : data.history.filter((h) => h.status !== "scheduled").length === 0 ? (
          <p className="text-sm text-gray-400 py-6">Nothing sent yet.</p>
        ) : (
          <div className="border border-gray-200 bg-white overflow-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-[10px] tracking-widest uppercase text-gray-400">
                <tr>
                  <th className="text-left font-normal px-4 py-2.5">Sent</th>
                  <th className="text-left font-normal px-4 py-2.5">Notification</th>
                  <th className="text-left font-normal px-4 py-2.5">Opens</th>
                  <th className="text-right font-normal px-4 py-2.5">Reached</th>
                  <th className="text-right font-normal px-4 py-2.5">Tapped</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {data.history.filter((h) => h.status !== "scheduled").map((r) => (
                  <tr key={r.id} className="border-t border-gray-100 align-top">
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">
                      {fmt(r.sent_at ?? r.send_at)}
                      <StatusTag status={r.status} />
                    </td>
                    <td className="px-4 py-3 max-w-[340px]">
                      <p className="text-gray-800">{r.title}</p>
                      {r.body && <p className="text-xs text-gray-400 line-clamp-2">{r.body}</p>}
                      {r.created_by && <p className="mt-0.5 text-[10px] text-gray-300">by {r.created_by}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 font-mono">{r.url}</td>
                    <td className="px-4 py-3 text-right text-gray-700 whitespace-nowrap">
                      {r.status === "cancelled" ? "—" : `${r.delivered}${r.recipients ? ` / ${r.recipients}` : ""}`}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-700 whitespace-nowrap">
                      {r.status === "sent" || r.status === "test" ? (
                        <>
                          {r.clicks}
                          {r.delivered > 0 && <span className="ml-1 text-[11px] text-gray-400">({Math.round((r.clicks / r.delivered) * 100)}%)</span>}
                        </>
                      ) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => reuse(r)} title="Copy into the form" className="inline-flex items-center gap-1 text-[11px] tracking-widest uppercase text-gray-400 hover:text-[#C97D5A]">
                        <RotateCcw size={12} /> Reuse
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function StatusTag({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    sent: ["", ""],
    test: ["Test", "bg-gray-100 text-gray-500"],
    cancelled: ["Cancelled", "bg-gray-100 text-gray-400"],
    failed: ["Failed", "bg-red-50 text-red-600"],
    sending: ["Sending", "bg-amber-50 text-amber-700"],
  };
  const [label, cls] = map[status] ?? [status, "bg-gray-100 text-gray-500"];
  if (!label) return null;
  return <span className={`ml-2 inline-block px-1.5 py-0.5 text-[9px] tracking-widest uppercase ${cls}`}>{label}</span>;
}

function Field({ label, count, children }: { label: string; count?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[11px] tracking-widest uppercase text-gray-500">{label}</span>
        {count && <span className="text-[10px] text-gray-300">{count}</span>}
      </div>
      {children}
    </div>
  );
}

/** Rough look of the notification on a computer and an Android phone (iPhones get email instead). */
function Preview({ title, body, image }: { title: string; body: string; image: string }) {
  const t = title || "Your title";
  const b = body || "Your message shows here.";
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-[10px] tracking-widest uppercase text-gray-400">Computer</p>
        <div className="rounded-[22px] p-4" style={{ background: "linear-gradient(160deg,#3b4a5c,#1d2430)" }}>
          <div className="flex gap-3 rounded-2xl bg-white/75 backdrop-blur px-3 py-2.5 shadow">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-192.png" alt="" className="h-9 w-9 rounded-lg shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-2">
                <p className="text-[13px] font-semibold text-gray-900 truncate">{t}</p>
                <span className="text-[11px] text-gray-500 shrink-0">now</span>
              </div>
              <p className="text-[13px] text-gray-800 leading-snug line-clamp-4">{b}</p>
              <p className="text-[11px] text-gray-500 mt-0.5">commongoodcocktailhouse.com</p>
            </div>
          </div>
        </div>
      </div>
      <div>
        <p className="mb-2 text-[10px] tracking-widest uppercase text-gray-400">Android</p>
        <div className="rounded-[22px] p-4 bg-[#1f2124]">
          <div className="rounded-2xl bg-[#2d3034] px-3.5 py-3 text-white shadow">
            <div className="flex items-center gap-1.5 text-[11px] text-white/60">
              <Bell size={11} /> Chrome · commongoodcocktailhouse.com · now
            </div>
            <div className="mt-1.5 flex gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium truncate">{t}</p>
                <p className="text-[13px] text-white/75 leading-snug line-clamp-3">{b}</p>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/icon-192.png" alt="" className="h-9 w-9 rounded-full shrink-0" />
            </div>
            {image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" className="mt-2.5 w-full max-h-44 object-cover rounded-lg" />
            )}
          </div>
        </div>
      </div>
      <p className="text-[11px] text-gray-400 leading-relaxed">
        Phones trim long text. Keep the title short and put the hook first.
      </p>
    </div>
  );
}
