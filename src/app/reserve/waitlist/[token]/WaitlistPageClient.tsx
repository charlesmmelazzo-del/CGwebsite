"use client";

import { useState } from "react";
import Link from "next/link";
import { Clock } from "lucide-react";
import type { WaitlistView } from "@/lib/reserve/types";
import { barDateTime, CONTACT_EMAIL, dateLong, seatingTimes, telHref } from "@/lib/reserve/format";
import TestModeBanner from "@/components/reserve/TestModeBanner";
import { api, ApiError, ErrorNote, GENERIC_ERROR, Modal, RvRoot, type RvTheme } from "@/components/reserve/ui";

const STATUS_WORDS: Record<WaitlistView["status"], string> = {
  waiting: "You're on the waitlist.",
  offered: "A reservation opened up for you.",
  accepted: "You accepted a reservation from the waitlist.",
  expired: "Your waitlist offer ran out.",
  left: "You're no longer on the waitlist.",
  removed: "You're no longer on the waitlist.",
};

/**
 * The guest's waitlist entry (build 01, section 7.5): what they're waiting for,
 * leave the list, and for a regular reservation, accept or decline an offer.
 */
export default function WaitlistPageClient({
  token,
  initial,
  problem,
  phone,
  theme,
}: {
  token: string;
  initial: WaitlistView | null;
  problem: string;
  phone: string;
  theme: RvTheme;
}) {
  const [view, setView] = useState<WaitlistView | null>(initial);
  const [busy, setBusy] = useState<"leave" | "accept" | "decline" | null>(null);
  const [error, setError] = useState("");
  const [confirmLeave, setConfirmLeave] = useState(false);
  const base = `/api/reserve/waitlist/${encodeURIComponent(token)}`;

  async function act(action: "leave" | "decline") {
    setBusy(action);
    setError("");
    try {
      setView(await api<WaitlistView>(`${base}/${action}`, { method: "POST", body: {} }));
      setConfirmLeave(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setBusy(null);
    }
  }

  async function accept() {
    setBusy("accept");
    setError("");
    try {
      const out = await api<{ status: string; reservation_url: string }>(`${base}/accept`, { method: "POST", body: {} });
      window.location.assign(out.reservation_url);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : GENERIC_ERROR);
      // The offer may have run out: show where the entry stands now.
      api<WaitlistView>(base).then(setView).catch(() => {});
      setBusy(null);
    }
  }

  if (!view) {
    return (
      <RvRoot theme={theme} className="min-h-screen py-12 md:py-16">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 text-center py-16" role="status">
          <p className="text-lg leading-relaxed">{problem || "We couldn't find that waitlist entry."}</p>
          <p className="mt-4 text-sm">
            <a className="rv-link" href={telHref(phone)}>
              {phone}
            </a>
          </p>
        </div>
      </RvRoot>
    );
  }

  const eventLink = view.event?.website_event_id ? `/events?event=${encodeURIComponent(view.event.website_event_id)}` : null;
  const offer = view.can_accept ? view.offer : null;

  return (
    <RvRoot theme={theme} className="min-h-screen py-12 md:py-16">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 rv-step">
        {view.test_mode && <TestModeBanner className="mb-6" />}
        <h1 className="rv-h2 text-[1.9rem] mb-2">Your waitlist spot</h1>
        <p className="text-lg mb-6" role="status">
          {STATUS_WORDS[view.status] ?? ""}
        </p>

        <div className="p-4 mb-8" style={{ borderLeft: "2px solid var(--rv-accent)", background: "var(--rv-soft)" }}>
          <p className="rv-label mb-1">{view.kind === "event" ? "Waiting for" : "Your request"}</p>
          <p className="leading-snug">{view.what}</p>
        </div>

        {offer && (
          <section className="mb-8 p-4" style={{ border: "2px solid var(--rv-ok)" }} aria-labelledby="wl-offer-h">
            <h2 id="wl-offer-h" className="font-medium tracking-wide flex items-center gap-2">
              <Clock size={16} aria-hidden="true" /> We&apos;re holding this for you
            </h2>
            <p className="mt-2 text-[15px]">
              {dateLong(offer.date)}, {seatingTimes(offer.start_min, offer.end_min)} · {offer.space} · party of {view.party_size}
            </p>
            <p className="text-sm mt-1 opacity-90">Accept by {barDateTime(offer.expires_at)}. After that it goes to the next guest on the list.</p>
            <div className="mt-4 flex flex-col sm:flex-row gap-2">
              <button type="button" className="rv-btn" onClick={accept} disabled={!!busy}>
                {busy === "accept" ? "Booking…" : "Accept this reservation"}
              </button>
              <button type="button" className="rv-btn rv-btn-ghost" onClick={() => act("decline")} disabled={!!busy}>
                {busy === "decline" ? "Saving…" : "No thanks"}
              </button>
            </div>
          </section>
        )}

        {view.status === "waiting" && (
          <p className="mb-8 leading-relaxed opacity-90">
            {view.kind === "event"
              ? "If a spot opens, we'll email everyone waiting whose request fits, all at once. Nothing is held: the first guest to book and pay gets it."
              : "If a time opens that fits, we'll email the next guest in line and hold it for them for a short while."}
          </p>
        )}

        <ErrorNote>{error}</ErrorNote>

        <div className="flex flex-col sm:flex-row gap-2 mt-4">
          {eventLink && (
            <Link className="rv-btn" href={eventLink}>
              {view.status === "waiting" ? "See the event" : "Book this event"}
            </Link>
          )}
          {view.kind === "regular" && !offer && view.status !== "waiting" && (
            <Link className="rv-btn" href="/reserve">
              Book another time
            </Link>
          )}
          {view.can_leave && (
            <button type="button" className="rv-btn rv-btn-ghost" onClick={() => setConfirmLeave(true)} disabled={!!busy}>
              Leave the waitlist
            </button>
          )}
        </div>

        <p className="mt-10 text-sm opacity-80">
          Questions? Email{" "}
          <a className="rv-link" href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>{" "}
          or call us at{" "}
          <a className="rv-link" href={telHref(phone)}>
            {phone}
          </a>
          .
        </p>
      </div>

      <Modal
        open={confirmLeave}
        onClose={() => busy !== "leave" && setConfirmLeave(false)}
        size="sm"
        title="Leave the waitlist?"
        footer={
          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
            <button type="button" className="rv-btn rv-btn-ghost" onClick={() => setConfirmLeave(false)} disabled={busy === "leave"}>
              Stay on it
            </button>
            <button type="button" className="rv-btn" onClick={() => act("leave")} disabled={busy === "leave"}>
              {busy === "leave" ? "Leaving…" : "Leave the waitlist"}
            </button>
          </div>
        }
      >
        <p className="opacity-90">{offer ? "This also lets go of the time we're holding for you." : "We won't email you if a spot opens."}</p>
      </Modal>
    </RvRoot>
  );
}
