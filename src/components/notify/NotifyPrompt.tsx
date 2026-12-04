"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bell, Check, X, Loader2 } from "lucide-react";
import { notifyState, turnOn, turnOff, standalone, OPEN_EVENT, type NotifyState } from "./pushClient";

/**
 * "Be the first to know": the opt-in card for website notifications.
 *
 * Shows a few seconds into a guest's first visit (never on the admin, the Pop
 * Up Zone, competitions or Passport). "Not now" puts it away for two weeks, and
 * after three of those it stays away for four months. Anyone can bring it back
 * from the footer's "Get notified" link.
 *
 *   Android, computers, and the iPhone Home Screen app → one tap, then the
 *   browser's own Allow box.
 *   iPhone in Safari → Apple only allows web notifications for a site added to
 *   the Home Screen, so the card walks them through it (and offers email).
 *   Instagram/Facebook's in-app browser on iPhone → open in Safari first.
 */

const SNOOZE_KEY = "cg-notify-snooze";      // { until: ms, count: n }
const SEEN_KEY = "cg-notify-seen";
const HIDDEN_ON = ["/admin", "/popup", "/compete", "/passport"];

const DELAY_MS = 6000;
const HOMESCREEN_DELAY_MS = 1500;

type View = "ask" | "email" | "done" | "already" | "blocked";

function readSnooze(): { until: number; count: number } {
  try {
    const v = JSON.parse(localStorage.getItem(SNOOZE_KEY) || "null");
    if (v && typeof v.until === "number") return { until: v.until, count: Number(v.count) || 0 };
  } catch { /* ignore */ }
  return { until: 0, count: 0 };
}

export default function NotifyPrompt() {
  const pathname = usePathname() ?? "/";
  const hiddenHere = HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(p + "/"));

  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [state, setState] = useState<NotifyState>("off");
  const [view, setView] = useState<View>("ask");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const decided = useRef(false);

  const show = useCallback(async (manual: boolean) => {
    // Until the server has its notification keys, stay out of the way.
    try {
      const k = await fetch("/api/push/key", { cache: "no-store" }).then((r) => r.json());
      if (!k.publicKey) return;
    } catch {
      return;
    }
    const s = await notifyState();
    setState(s);
    setError("");
    if (s === "on") {
      if (!manual) return;
      setView("already");
    } else if (s === "blocked") {
      if (!manual) return;
      setView("blocked");
    } else {
      setView(s === "unsupported" ? "email" : "ask");
    }
    setLeaving(false);
    setOpen(true);
    try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* ignore */ }
  }, []);

  // Automatic showing: once per page load, on public pages, unless snoozed.
  useEffect(() => {
    if (hiddenHere || decided.current) return;
    let onFlag = false;
    try { onFlag = localStorage.getItem("cg-notify-on") === "1"; } catch { /* ignore */ }
    if (onFlag) return;
    if (readSnooze().until > Date.now()) return;
    const fromHome = standalone();
    const t = setTimeout(() => { decided.current = true; show(false); }, fromHome ? HOMESCREEN_DELAY_MS : DELAY_MS);
    return () => clearTimeout(t);
  }, [hiddenHere, show]);

  // The footer's "Get notified" link.
  useEffect(() => {
    const h = () => { show(true); };
    window.addEventListener(OPEN_EVENT, h);
    return () => window.removeEventListener(OPEN_EVENT, h);
  }, [show]);

  const close = useCallback((snooze: boolean) => {
    if (snooze) {
      const s = readSnooze();
      const count = s.count + 1;
      const days = count >= 3 ? 120 : 14;
      try { localStorage.setItem(SNOOZE_KEY, JSON.stringify({ until: Date.now() + days * 86400000, count })); } catch { /* ignore */ }
    }
    setLeaving(true);
    setTimeout(() => setOpen(false), 260);
  }, []);

  // Escape closes (counts as "Not now").
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") close(view === "ask" || view === "email"); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, view, close]);

  async function onTurnOn() {
    setBusy(true);
    setError("");
    const r = await turnOn();
    setBusy(false);
    setState(r.state);
    if (r.state === "on") {
      setView("done");
      setTimeout(() => close(false), 3500);
    } else if (r.state === "blocked") {
      setView("blocked");
    } else if (r.error) {
      setError(r.error);
    }
  }

  async function onEmail(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/popup/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source: "notify", website: new FormData(e.currentTarget).get("website") }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      try { localStorage.setItem(SNOOZE_KEY, JSON.stringify({ until: Date.now() + 120 * 86400000, count: 3 })); } catch { /* ignore */ }
      setView("done");
      setTimeout(() => close(false), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open || hiddenHere) return null;

  const needsInstall = state === "needs-install" || state === "in-app";
  const emailOnly = state === "unsupported";

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="cg-notify-title"
      className={`cg-notify ${leaving ? "cg-notify--out" : ""}`}
    >
      <button
        type="button"
        onClick={() => close(view === "ask" || view === "email")}
        aria-label="Close"
        className="absolute top-3 right-3 p-1.5 text-[#EDE6D6]/50 hover:text-[#EDE6D6] transition-colors"
      >
        <X size={18} strokeWidth={1.5} />
      </button>

      {view === "done" ? (
        <div className="flex items-center gap-4 py-2">
          <span className="cg-notify__badge"><Check size={20} strokeWidth={1.5} /></span>
          <div>
            <p id="cg-notify-title" className="cg-notify__title">You&rsquo;re in. Cheers!</p>
            <p className="cg-notify__body mt-1">
              {state === "on" ? "We’ll give you a heads-up when something new is happening at Common Good." : "You’re on the Common Good list."}
            </p>
          </div>
        </div>
      ) : view === "already" ? (
        <div>
          <div className="flex items-center gap-4">
            <span className="cg-notify__badge"><Bell size={20} strokeWidth={1.5} /></span>
            <p id="cg-notify-title" className="cg-notify__title">Notifications are on</p>
          </div>
          <p className="cg-notify__body mt-3">This device gets a heads-up when we post new events, menus and pop-ups.</p>
          <div className="mt-5 flex gap-3">
            <button type="button" className="cg-notify__btn" onClick={() => close(false)}>Keep them on</button>
            <button
              type="button"
              className="cg-notify__ghost"
              onClick={async () => { await turnOff(); setState("off"); close(false); }}
            >
              Turn off
            </button>
          </div>
        </div>
      ) : view === "blocked" ? (
        <div>
          <div className="flex items-center gap-4">
            <span className="cg-notify__badge"><Bell size={20} strokeWidth={1.5} /></span>
            <p id="cg-notify-title" className="cg-notify__title">Notifications are blocked</p>
          </div>
          <p className="cg-notify__body mt-3">
            This browser is set to block notifications from us. You can allow them in your browser&rsquo;s site settings,
            or get the news by email instead.
          </p>
          <EmailForm email={email} setEmail={setEmail} busy={busy} onSubmit={onEmail} />
          {error && <p className="cg-notify__error">{error}</p>}
        </div>
      ) : (
        <div>
          <div className="flex items-center gap-4 pr-6">
            <span className="cg-notify__badge"><Bell size={20} strokeWidth={1.5} /></span>
            <p id="cg-notify-title" className="cg-notify__title">Be the first to know</p>
          </div>
          <p className="cg-notify__body mt-3">
            {emailOnly
              ? "Get a heads-up when we post new events, menus and pop-ups at Common Good. Just the good stuff, never a flood."
              : `Get a heads-up ${onPhone() ? "on your phone " : ""}when we post new events, menus and pop-ups at Common Good. Just the good stuff, never a flood.`}
          </p>

          {view === "ask" && needsInstall && (
            <ol className="cg-notify__steps">
              {state === "in-app" && (
                <li><span>1</span><p>Open this page in <b>Safari</b> (tap <b>•••</b> then <b>Open in Safari</b>)</p></li>
              )}
              <li>
                <span>{state === "in-app" ? 2 : 1}</span>
                <p>Tap <ShareIcon /> <b>Share</b> at the bottom of Safari</p>
              </li>
              <li>
                <span>{state === "in-app" ? 3 : 2}</span>
                <p>Choose <AddIcon /> <b>Add to Home Screen</b></p>
              </li>
              <li>
                <span>{state === "in-app" ? 4 : 3}</span>
                <p>Open <b>Common Good</b> from your Home Screen and tap <b>Allow</b></p>
              </li>
            </ol>
          )}

          {view === "ask" && !needsInstall && (
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="button" className="cg-notify__btn" onClick={onTurnOn} disabled={busy}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Bell size={15} strokeWidth={1.5} />}
                Turn on notifications
              </button>
              <button type="button" className="cg-notify__ghost" onClick={() => close(true)}>Not now</button>
            </div>
          )}

          {(view === "email" || needsInstall) && (
            <>
              {needsInstall && <p className="cg-notify__or">or get it by email</p>}
              <EmailForm email={email} setEmail={setEmail} busy={busy} onSubmit={onEmail} />
            </>
          )}

          {view === "ask" && !needsInstall && (
            <button type="button" className="cg-notify__link" onClick={() => setView("email")}>
              Rather get email?
            </button>
          )}
          {view === "email" && !emailOnly && !needsInstall && (
            <button type="button" className="cg-notify__link" onClick={() => setView("ask")}>
              Back to phone notifications
            </button>
          )}
          {needsInstall && (
            <button type="button" className="cg-notify__link" onClick={() => close(true)}>Not now</button>
          )}

          {error && <p className="cg-notify__error">{error}</p>}
        </div>
      )}
    </div>
  );
}

function onPhone() {
  return typeof navigator !== "undefined" && /iphone|ipad|ipod|android/i.test(navigator.userAgent);
}

function EmailForm({
  email, setEmail, busy, onSubmit,
}: {
  email: string;
  setEmail: (v: string) => void;
  busy: boolean;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="mt-3 flex gap-2">
      <input type="text" name="website" hidden tabIndex={-1} autoComplete="off" />
      <input
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        placeholder="you@example.com"
        aria-label="Email address"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="cg-notify__input"
      />
      <button type="submit" className="cg-notify__btn shrink-0" disabled={busy}>
        {busy ? <Loader2 size={15} className="animate-spin" /> : "Sign up"}
      </button>
    </form>
  );
}

/** iOS's Share glyph: a box with an arrow out of the top. */
function ShareIcon() {
  return (
    <svg className="cg-notify__glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v12" /><path d="M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}

/** iOS's Add to Home Screen glyph: a rounded square with a plus. */
function AddIcon() {
  return (
    <svg className="cg-notify__glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8v8M8 12h8" />
    </svg>
  );
}
