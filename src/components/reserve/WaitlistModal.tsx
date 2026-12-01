"use client";

import { useEffect, useRef, useState } from "react";
import type { UnavailableReason, WaitlistJoinResult, WaitlistWant } from "@/lib/reserve/types";
import { dateLong, seatingTimes, time12 } from "@/lib/reserve/format";
import GuestIdentity, { type GuestIdentityHandle } from "./GuestIdentity";
import TestModeBanner from "./TestModeBanner";
import { api, ApiError, Choice, ErrorNote, GENERIC_ERROR, Honeypot, Modal, Stepper } from "./ui";

/** What the guest is waiting for. */
export type WaitlistTarget =
  | {
      kind: "event";
      websiteEventId: string;
      eventTitle: string;
      seating: { id: number; name: string; date: string; start_min: number; end_min: number };
      /** The kinds of spot the guest may ask for (general admission, a table, or either). */
      wants: WaitlistWant[];
      defaultWant: WaitlistWant;
      party: number;
      maxParty: number;
    }
  | {
      kind: "regular";
      date: string;
      party: number;
      partyRange: { min: number; max: number };
      /** Pre-fill the time range (minutes from midnight), e.g. around the day's openings. */
      fromMin?: number;
      toMin?: number;
    };

/** Why there's no waitlist for a range (the Bible's reason, in the website's words). */
export const NO_WAITLIST_WORDS: Record<UnavailableReason | "available", string> = {
  available: "There are open times in that range. Please book one of them.",
  full: "",
  closed: "We aren't taking reservations then, so there's no waitlist for it.",
  blackout: "That time isn't available for reservations, so there's no waitlist for it.",
  event: "That time is set aside for an event, so there's no waitlist for it.",
  outside_window: "That time is outside when we take online reservations, so there's no waitlist for it.",
  party_size: "We don't have a space for a party that size. Please call us.",
};

const WANT_LABEL: Record<WaitlistWant, string> = { ga: "General admission", table: "A table", either: "Either one" };

// Start times offered for a regular waitlist entry: every half hour, 7:00 AM to 11:30 PM.
const TIMES: number[] = Array.from({ length: 34 }, (_, i) => 7 * 60 + i * 30);
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const nearestTime = (min: number | undefined, fallback: number) => {
  if (min == null) return fallback;
  return TIMES.reduce((best, t) => (Math.abs(t - min) < Math.abs(best - min) ? t : best), TIMES[0]);
};

/**
 * "Join the waitlist": party size, what they want (events) or a range of start
 * times (regular reservations), and the guest's details. The Bible emails a
 * confirmation with a link to leave the list.
 */
export default function WaitlistModal({ open, onClose, target }: { open: boolean; onClose: () => void; target: WaitlistTarget | null }) {
  const [party, setParty] = useState(2);
  const [want, setWant] = useState<WaitlistWant>("either");
  const [from, setFrom] = useState(17 * 60);
  const [to, setTo] = useState(20 * 60);
  const [ready, setReady] = useState(false);
  const [company, setCompany] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<WaitlistJoinResult | null>(null);
  const renderedAt = useRef(0);
  const who = useRef<GuestIdentityHandle>(null);
  // A fresh form each time it opens (the identity step remounts with the key).
  const [formKey, setFormKey] = useState(0);
  // Regular entries: the Bible says whether this date, party and range is booked up (only then is there a waitlist).
  const [rangeCheck, setRangeCheck] = useState<{ loading: boolean; waitlist: boolean; message: string }>({ loading: false, waitlist: true, message: "" });

  useEffect(() => {
    if (!open || !target || target.kind !== "regular" || done) return;
    if (to < from) {
      setRangeCheck({ loading: false, waitlist: false, message: "The latest start must be after the earliest." });
      return;
    }
    const ctrl = new AbortController();
    setRangeCheck((c) => ({ ...c, loading: true }));
    const timer = setTimeout(() => {
      api<{ available: boolean; reason: UnavailableReason | null; waitlist: boolean }>(
        `/api/reserve/availability?date=${target.date}&party=${party}&from=${hhmm(from)}&to=${hhmm(to)}`,
        { signal: ctrl.signal },
      )
        .then((a) =>
          setRangeCheck({
            loading: false,
            waitlist: a.waitlist === true,
            message: a.waitlist ? "" : a.available || !a.reason ? NO_WAITLIST_WORDS.available : NO_WAITLIST_WORDS[a.reason] || NO_WAITLIST_WORDS.closed,
          }),
        )
        .catch((e) => {
          if ((e as Error).name === "AbortError") return;
          // Can't tell: let the guest try; the Bible still refuses a range that isn't booked up.
          setRangeCheck({ loading: false, waitlist: true, message: "" });
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [open, target, party, from, to, done]);

  useEffect(() => {
    if (!open || !target) return;
    renderedAt.current = Date.now();
    setFormKey((k) => k + 1);
    setReady(false);
    setError("");
    setDone(null);
    setBusy(false);
    if (target.kind === "event") {
      setParty(Math.max(1, Math.min(target.maxParty, target.party)));
      setWant(target.defaultWant);
    } else {
      setParty(Math.max(target.partyRange.min, Math.min(target.partyRange.max, target.party)));
      setFrom(nearestTime(target.fromMin, 17 * 60));
      setTo(nearestTime(target.toMin, 20 * 60));
    }
  }, [open, target]);

  if (!target) return null;

  const min = target.kind === "event" ? 1 : target.partyRange.min;
  const max = target.kind === "event" ? Math.max(1, target.maxParty) : target.partyRange.max;
  const what =
    target.kind === "event"
      ? `${target.eventTitle} · ${target.seating.name} · ${dateLong(target.seating.date)}, ${seatingTimes(target.seating.start_min, target.seating.end_min)}`
      : dateLong(target.date);

  async function join() {
    if (!target) return;
    setError("");
    if (target.kind === "regular" && to < from) return setError("The latest start must be after the earliest.");
    const id = who.current?.value();
    if (!id) return;
    setBusy(true);
    try {
      const body =
        target.kind === "event"
          ? { kind: "event", website_event_id: target.websiteEventId, seating_id: target.seating.id, want, party_size: party }
          : { kind: "regular", date: target.date, time_from: hhmm(from), time_to: hhmm(to), party_size: party };
      const out = await api<WaitlistJoinResult | { ok: true }>("/api/reserve/waitlist", {
        body: { ...body, ...id, company, rendered_at: renderedAt.current },
      });
      setDone("status" in out ? out : { ok: true, status: "waiting", replayed: false, test_mode: false });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : GENERIC_ERROR);
      if (e instanceof ApiError && /lookup/i.test(e.message)) who.current?.reset();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Join the waitlist"
      footer={
        done ? (
          <button type="button" className="rv-btn w-full" onClick={onClose}>
            Done
          </button>
        ) : ready ? (
          <div>
            <ErrorNote>{error}</ErrorNote>
            <button
              type="button"
              className="rv-btn w-full mt-2"
              disabled={busy || (target.kind === "regular" && (rangeCheck.loading || !rangeCheck.waitlist))}
              onClick={join}
            >
              {busy ? "Joining…" : "Join the waitlist"}
            </button>
          </div>
        ) : undefined
      }
    >
      {done ? (
        <div role="status" className="rv-step">
          {done.test_mode && <TestModeBanner className="mb-4" />}
          <p className="text-lg mb-2" style={{ fontFamily: "var(--font-display)" }}>
            {done.replayed ? "You're already on the waitlist." : "You're on the waitlist."}
          </p>
          {done.replayed && (
            // A repeat: the Bible re-sends the link by email and never returns it here.
            <p className="opacity-90 leading-relaxed mb-3">{done.message || "Check your email for the link to your waitlist spot."}</p>
          )}
          <p className="opacity-90 leading-relaxed">
            {target.kind === "event"
              ? "If a spot opens, we'll email everyone waiting whose request fits, all at once. The first guest to book and pay gets it, so book quickly when you hear from us."
              : "If a time opens that fits, we'll email the next guest in line and hold it for them for a short while. Watch for an email with an \"Accept this reservation\" button."}
          </p>
          {!done.replayed && (
            <p className="opacity-90 leading-relaxed mt-3">We&apos;ve emailed you a confirmation with a link to leave the waitlist.</p>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <p className="text-sm opacity-85">{what}</p>
          <Honeypot value={company} onChange={setCompany} />

          <div>
            <h3 className="rv-label mb-2">Party size</h3>
            <Stepper value={party} min={min} max={max} onChange={setParty} label="Party size on the waitlist" />
          </div>

          {target.kind === "event" && target.wants.length > 1 && (
            <div>
              <h3 className="rv-label mb-2">What would you take?</h3>
              <div className="flex flex-wrap gap-2">
                {target.wants.map((w) => (
                  <Choice key={w} pressed={want === w} onClick={() => setWant(w)}>
                    {WANT_LABEL[w]}
                  </Choice>
                ))}
              </div>
            </div>
          )}

          {target.kind === "regular" && (
            <div>
              <h3 className="rv-label mb-2">Start times that work for you</h3>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label htmlFor="wl-from" className="block text-sm mb-1.5">
                    Earliest
                  </label>
                  <select id="wl-from" className="rv-input w-auto pr-8" value={from} onChange={(e) => setFrom(Number(e.target.value))}>
                    {TIMES.map((t) => (
                      <option key={t} value={t}>
                        {time12(t)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="wl-to" className="block text-sm mb-1.5">
                    Latest
                  </label>
                  <select id="wl-to" className="rv-input w-auto pr-8" value={to} onChange={(e) => setTo(Number(e.target.value))}>
                    {TIMES.map((t) => (
                      <option key={t} value={t}>
                        {time12(t)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {!rangeCheck.loading && !rangeCheck.waitlist && rangeCheck.message && (
                <p className="text-sm mt-3" role="status" style={{ color: "var(--rv-warn)" }}>
                  {rangeCheck.message}
                </p>
              )}
            </div>
          )}

          <div>
            <h3 className="rv-label mb-2">Your details</h3>
            <GuestIdentity key={formKey} ref={who} idPrefix="wl" company={company} renderedAt={renderedAt.current} onReady={setReady} />
          </div>
        </div>
      )}
    </Modal>
  );
}
