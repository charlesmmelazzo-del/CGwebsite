"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import type {
  GuestReservation,
  PaidBookingStart,
  PaidEventBooking,
  PaidKind,
  PaidQuote,
  PaidSeating,
  WaitlistWant,
} from "@/lib/reserve/types";
import { barClock, CONTACT_EMAIL, dateLong, money, seatingTimes, telHref } from "@/lib/reserve/format";
import GuestIdentity, { newSubmissionId, type GuestIdentityHandle } from "./GuestIdentity";
import TestModeBanner from "./TestModeBanner";
import ReleaseHoldButton, { GONE_CODES, PAID_CODES } from "./ReleaseHold";
import WaitlistModal, { type WaitlistTarget } from "./WaitlistModal";
import { api, ApiError, Choice, ErrorNote, GENERIC_ERROR, Honeypot, Loading, Modal, SkeletonRow, Stepper } from "./ui";

/**
 * Tickets for a paid event (build 01, section 4): seating → general admission
 * or a table → details → review (the Bible's quote) → policies → Stripe.
 *
 * Every amount on screen comes from the Bible (event details and its quote);
 * this component only formats cents. The booking itself is made by the Bible,
 * which holds the spot and returns the Stripe Checkout link we redirect to.
 */

/** Remembered per browser so a guest who left Stripe can go back to pay, or let the hold go and start over. */
const PENDING_KEY = (websiteEventId: string) => `cg-paid-pending:${websiteEventId}`;
interface PendingHold {
  token: string;
  hold_expires_at: string | null;
}
function readPending(websiteEventId: string): PendingHold | null {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY(websiteEventId));
    if (!raw) return null;
    const v = JSON.parse(raw) as PendingHold;
    if (!v?.token) return null;
    if (v.hold_expires_at && Date.parse(v.hold_expires_at) < Date.now()) {
      window.localStorage.removeItem(PENDING_KEY(websiteEventId));
      return null;
    }
    return v;
  } catch {
    return null;
  }
}
function writePending(websiteEventId: string, v: PendingHold | null) {
  try {
    if (v) window.localStorage.setItem(PENDING_KEY(websiteEventId), JSON.stringify(v));
    else window.localStorage.removeItem(PENDING_KEY(websiteEventId));
  } catch {
    /* private window or storage blocked: the flow works without it */
  }
}

const feeWords = (fee: { cents: number; label: string } | null | undefined) =>
  fee && fee.cents > 0 ? `${money(fee.cents, { short: true })} ${fee.label.toLowerCase()}` : "";

export default function PaidBookingFlow({
  booking,
  websiteEventId,
  phone,
  reload,
}: {
  booking: PaidEventBooking;
  websiteEventId: string;
  phone: string;
  /** Load the event details again (e.g. a table was just taken). */
  reload: () => void;
}) {
  const seatings = booking.seatings;
  const [seatingId, setSeatingId] = useState<number | null>(() => {
    const open = seatings.filter((s) => s.on_sale && !s.sold_out);
    return seatings.length === 1 && open.length === 1 ? open[0].id : null;
  });
  const seating = seatings.find((s) => s.id === seatingId) ?? null;
  const [packageId, setPackageId] = useState<number | null>(null);
  const [kind, setKind] = useState<PaidKind | null>(null);
  const [party, setParty] = useState(2);
  const [tableId, setTableId] = useState<number | null>(null);

  const [quote, setQuote] = useState<PaidQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");

  const [identityReady, setIdentityReady] = useState(false);
  const who = useRef<GuestIdentityHandle>(null);
  const [company, setCompany] = useState("");
  const renderedAt = useRef(0);
  const submissionId = useRef(newSubmissionId());

  const [policiesOpen, setPoliciesOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState("");
  const [payWaitlist, setPayWaitlist] = useState(false);
  /** A hold this guest already has in the seating (409 pending_hold with its Stripe page): where to finish paying. */
  const [resumeHref, setResumeHref] = useState<string | null>(null);

  const [waitlist, setWaitlist] = useState<WaitlistTarget | null>(null);
  /**
   * This browser's own unpaid hold for the event (its reservation token was handed back when the booking was
   * started here). Only with that token can the guest release it; a booking found by email or phone never can.
   */
  const [pending, setPending] = useState<{ token: string; checkout_url: string | null; holdUntil: string | null; seatingId: number | null } | null>(null);
  /** The Pay step was refused because of an unpaid hold in this seating. */
  const [pendingHoldError, setPendingHoldError] = useState(false);
  /** After the guest released their hold (or it was already gone): where to say so. */
  const [released, setReleased] = useState<{ where: "banner" | "details" | "review"; text: string } | null>(null);
  /** The guest's payment went through after all: link to that booking. */
  const [paidAfterAll, setPaidAfterAll] = useState<string | null>(null);

  const kindRef = useRef<HTMLElement>(null);
  const detailsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    renderedAt.current = Date.now();
    // Coming back from Stripe with the Back button restores this page as it was: let the Pay button work again.
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setPaying(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  // ── An unfinished payment from earlier in this browser ──
  /** Look up the hold this browser started (if any) and whether it is still waiting for payment. */
  async function loadPending(signal?: AbortSignal) {
    const saved = readPending(websiteEventId);
    if (!saved) {
      setPending(null);
      return;
    }
    try {
      const v = await api<GuestReservation>(`/api/reserve/r/${encodeURIComponent(saved.token)}`, { signal });
      if (!v.closed && v.payment?.pending) {
        setPending({ token: saved.token, checkout_url: v.payment.checkout_url, holdUntil: v.payment.hold_expires_at, seatingId: v.payment.seating?.id ?? null });
      } else {
        writePending(websiteEventId, null);
        setPending(null);
      }
    } catch {
      /* can't check now: keep what we have */
    }
  }
  useEffect(() => {
    const ctrl = new AbortController();
    void loadPending(ctrl.signal);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [websiteEventId]);

  /** The hold is gone (released now, or it had already ended): carry on with the new booking, no page reload. */
  function holdGone(where: "banner" | "details" | "review", text: string) {
    writePending(websiteEventId, null);
    setPending(null);
    setPendingHoldError(false);
    setResumeHref(null);
    setPayError("");
    setPaidAfterAll(null);
    who.current?.clearLimit();
    setReleased({ where, text });
    reload(); // the spot shows as free again
  }

  /** "Finish paying" and "Cancel it and start over" for this browser's own unpaid hold. */
  function heldActions(where: "banner" | "details" | "review") {
    if (!pending) return null;
    const finishHref = pending.checkout_url ?? resumeHref ?? `/reserve/r/${encodeURIComponent(pending.token)}`;
    return (
      <div className="mt-3 flex flex-col sm:flex-row gap-2">
        <a className="rv-btn" href={finishHref}>
          Finish paying
        </a>
        <ReleaseHoldButton
          token={pending.token}
          where={{ website_event_id: websiteEventId, ...(where !== "banner" && pending.seatingId ? { seating_id: pending.seatingId } : {}) }}
          label="Cancel it and start over"
          onDone={() => holdGone(where, "Released. Nothing was charged. You can carry on with your new booking.")}
          onRefused={(e) => {
            const code = typeof e.body.code === "string" ? e.body.code : "";
            if (GONE_CODES.includes(code)) {
              holdGone(where, "That booking had already ended. Nothing was charged. You can carry on.");
              return true;
            }
            if (PAID_CODES.includes(code)) {
              // The payment went through after all: that booking stands.
              const href = `/reserve/r/${encodeURIComponent(pending.token)}`;
              writePending(websiteEventId, null);
              setPending(null);
              setPendingHoldError(false);
              setPayError(e.message);
              setPaidAfterAll(href);
              return true;
            }
            return false;
          }}
        />
      </div>
    );
  }

  // ── Choices that depend on the seating ──
  const packages = seating?.packages ?? [];
  const pkg = packages.length === 1 ? packages[0] : packages.find((p) => p.id === packageId) ?? null;
  const ga = seating?.general_admission ?? null;
  const gaOpen = !!ga && !ga.sold_out && ga.remaining > 0;
  const tablesOpen = !!seating && seating.tables_offered && seating.tables.length > 0;

  // A table sets the party: a table for 4 comes with 4 tickets. The guest
  // count is only asked for general admission, or for a table that takes a range.
  const freeTables = useMemo(() => seating?.tables ?? [], [seating]);
  const table = freeTables.find((t) => t.table_id === tableId) ?? null;
  const tableFixed = !!table && table.min_guests === table.max_guests;
  const partyMin = kind === "table" ? (table?.min_guests ?? 1) : 1;
  const partyMax = kind === "table" ? (table?.max_guests ?? 1) : Math.max(1, ga?.max_party ?? 1);
  // Free tables grouped by how many they seat, smallest first.
  const tableGroups = useMemo(() => {
    const groups = new Map<string, { min: number; max: number; tables: typeof freeTables }>();
    for (const t of freeTables) {
      const key = `${t.min_guests}-${t.max_guests}`;
      const g = groups.get(key) ?? { min: t.min_guests, max: t.max_guests, tables: [] };
      g.tables.push(t);
      groups.set(key, g);
    }
    return Array.from(groups.values()).sort((x, y) => x.max - y.max || x.min - y.min);
  }, [freeTables]);
  const tableSizeWords = (() => {
    const sizes = tableGroups.map((g) => (g.min === g.max ? `${g.max}` : `${g.min} to ${g.max}`));
    if (!sizes.length) return "";
    const list = sizes.length === 1 ? sizes[0] : `${sizes.slice(0, -1).join(", ")} and ${sizes[sizes.length - 1]}`;
    return `Tables for ${list} available.`;
  })();

  // Keep later picks only while they still make sense.
  useEffect(() => {
    if (!seating) return;
    if (kind === "ga" && !gaOpen) setKind(null);
    if (kind === "table" && !tablesOpen) setKind(null);
    if (!kind) {
      if (gaOpen && !tablesOpen) setKind("ga");
      else if (tablesOpen && !gaOpen) setKind("table");
    }
  }, [seating, kind, gaOpen, tablesOpen]);
  useEffect(() => {
    setParty((p) => Math.min(partyMax, Math.max(partyMin, p)));
  }, [partyMin, partyMax]);
  useEffect(() => {
    if (kind !== "table") return;
    if (tableId !== null && !freeTables.some((t) => t.table_id === tableId)) setTableId(null);
    if (tableId === null && freeTables.length === 1) setTableId(freeTables[0].table_id);
  }, [kind, freeTables, tableId]);

  const choiceReady = !!seating && !!pkg && !!kind && (kind === "ga" || !!table);

  // ── The Bible's price for this choice ──
  useEffect(() => {
    setQuote(null);
    setQuoteError("");
    if (!choiceReady || !seating || !pkg || !kind) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setQuoteLoading(true);
      api<PaidQuote>(`/api/reserve/events/${encodeURIComponent(websiteEventId)}/quote`, {
        body: {
          seating_id: seating.id,
          package_id: pkg.id,
          kind,
          ...(kind === "table" && table ? { table_id: table.table_id } : {}),
          party_size: party,
        },
        signal: ctrl.signal,
      })
        .then(setQuote)
        .catch((e) => {
          if ((e as Error).name === "AbortError") return;
          setQuoteError(e instanceof ApiError ? e.message : GENERIC_ERROR);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setQuoteLoading(false);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [choiceReady, seating, pkg, kind, table, party, websiteEventId]);

  function pickSeating(s: PaidSeating) {
    if (s.id === seatingId) return;
    setSeatingId(s.id);
    setPackageId(null);
    setKind(null);
    setTableId(null);
    setPayError("");
    setIdentityReady(false); // the details step starts again for the new seating (its own booking limit)
    requestAnimationFrame(() => kindRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function openWaitlist(s: PaidSeating, wantHint?: WaitlistWant) {
    const wants: WaitlistWant[] = [];
    if (s.general_admission) wants.push("ga");
    if (s.tables_offered) wants.push("table");
    if (wants.length > 1) wants.push("either");
    const defaultWant: WaitlistWant = wantHint && wants.includes(wantHint) ? wantHint : wants.length > 1 ? "either" : wants[0] ?? "either";
    setWaitlist({
      kind: "event",
      websiteEventId,
      eventTitle: booking.title,
      seating: { id: s.id, name: s.name, date: s.date, start_min: s.start_min, end_min: s.end_min },
      wants: wants.length ? wants : ["either"],
      defaultWant,
      party,
      maxParty: 20,
    });
  }

  function review() {
    setPayError("");
    setPayWaitlist(false);
    setResumeHref(null);
    setPendingHoldError(false);
    setReleased(null);
    setPaidAfterAll(null);
    if (!quote || !quote.available) return;
    if (!who.current?.value()) return;
    setAgreed(false);
    setPoliciesOpen(true);
  }

  async function pay() {
    if (!agreed || !seating || !pkg || !kind) return;
    const id = who.current?.value();
    if (!id) {
      setPoliciesOpen(false);
      return;
    }
    setPaying(true);
    setPayError("");
    setPayWaitlist(false);
    try {
      const out = await api<PaidBookingStart>("/api/reserve/paid-bookings", {
        body: {
          website_event_id: websiteEventId,
          seating_id: seating.id,
          package_id: pkg.id,
          kind,
          ...(kind === "table" && table ? { table_id: table.table_id } : {}),
          party_size: party,
          policy_ack: true,
          ...id,
          company,
          rendered_at: renderedAt.current,
          submission_id: submissionId.current,
        },
      });
      if (out.checkout_url) {
        writePending(websiteEventId, { token: out.token, hold_expires_at: out.hold_expires_at });
        window.location.assign(out.checkout_url);
        return; // leave "Taking you to payment…" showing while the browser goes
      }
      if (out.reservation_url) {
        writePending(websiteEventId, null);
        window.location.assign(out.reservation_url);
        return;
      }
      throw new ApiError(502, "We couldn't start the payment. Please try again in a minute.", {});
    } catch (e) {
      setPaying(false);
      setPoliciesOpen(false);
      const err = e instanceof ApiError ? e : null;
      setPayError(err ? err.message : GENERIC_ERROR);
      if (err?.body.waitlist === true || err?.body.sold_out === true) setPayWaitlist(true);
      // Already holding a spot in this seating: the Bible's sentence, plus a way back to that booking when it gave one.
      // (the server passes checkout_url on only when it is an https link)
      if (err?.body.pending_hold === true && typeof err.body.checkout_url === "string" && err.body.checkout_url.startsWith("https://")) {
        setResumeHref(err.body.checkout_url);
      }
      // An unpaid hold in this seating: if it is the one this browser started, the guest may release it here.
      if (err?.body.pending_hold === true) {
        setPendingHoldError(true);
        void loadPending();
      }
      if (err?.body.taken === true || err?.body.sold_out === true || err?.body.remaining !== undefined) {
        setTableId(null);
        reload();
      }
      if (err && /lookup/i.test(err.message)) who.current?.reset();
      // Test bookings were just turned off for this event: load it again so the page says so.
      if (err?.body.test_bookings_allowed === false) reload();
    }
  }

  const testBanner = booking.test_mode ? <TestModeBanner className="mb-6" /> : null;

  // A test copy of the site (staging) while the event's "Allow test bookings" is off: show the event and its
  // packages, but nothing to book. Never on the live site (test_mode is false there).
  if (booking.test_mode && booking.test_bookings_allowed === false) {
    return (
      <div className="max-w-2xl mx-auto">
        {testBanner}
        <p className="mb-8 p-4 text-[15px]" role="status" style={{ border: "1px solid var(--rv-warn)", background: "var(--rv-soft)" }}>
          Test bookings are turned off for this event. An admin can turn them on in the CG Bible.
        </p>
        <ul className="space-y-3" aria-label="Seatings">
          {seatings.map((s) => (
            <li key={s.id} className="rv-card">
              <h3 className="text-lg leading-snug" style={{ fontFamily: "var(--font-display)" }}>
                {s.name}
              </h3>
              <p className="text-sm mt-1 opacity-85">
                {dateLong(s.date)} · {seatingTimes(s.start_min, s.end_min)}
              </p>
              {s.packages.map((p) => (
                <div key={p.id} className="mt-3">
                  <p className="flex flex-wrap justify-between gap-x-4">
                    <span className="font-medium">{p.name}</span>
                    <span className="whitespace-nowrap">{money(p.price_cents, { short: true })} per guest</span>
                  </p>
                  {p.tagline && <p className="text-[15px] mt-1 italic opacity-90">{p.tagline}</p>}
                  {p.includes.length > 0 && (
                    <ul className="text-sm mt-2 space-y-1 list-disc pl-5 opacity-90">
                      {p.includes.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              {s.note && <p className="text-sm mt-2 opacity-80 whitespace-pre-line">{s.note}</p>}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (!seatings.length) {
    return (
      <div>
        {testBanner}
        <p>
          Tickets aren&apos;t on sale online yet. Questions? Call us at{" "}
          <a className="rv-link" href={telHref(phone)}>
            {phone}
          </a>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      {testBanner}
      <Honeypot value={company} onChange={setCompany} />

      {pending && (
        <div className="mb-8 p-4 text-[15px] leading-relaxed" role="status" style={{ border: "1px solid var(--rv-warn)", background: "var(--rv-soft)" }}>
          <p className="font-medium">You started a booking but haven&apos;t paid yet.</p>
          <p className="text-sm mt-1 opacity-90">
            {pending.checkout_url
              ? `Nothing has been charged. We're holding your spot${pending.holdUntil ? ` until ${barClock(pending.holdUntil)}` : ""}. Finish paying, or cancel it to start over.`
              : "Nothing has been charged. Your hold is running out; cancel it to start over now."}
          </p>
          {heldActions("banner")}
        </div>
      )}
      {released?.where === "banner" && <ReleasedNote text={released.text} />}

      {!booking.payments_ready && (
        <p className="mb-8 p-4 text-[15px]" role="status" style={{ border: "1px solid var(--rv-warn)", background: "var(--rv-soft)" }}>
          Online payment isn&apos;t set up yet. Please call us at{" "}
          <a className="rv-link" href={telHref(phone)}>
            {phone}
          </a>{" "}
          to book.
        </p>
      )}

      {/* ── 1. Seating ── */}
      <section aria-labelledby="pe-seating-h" className="mb-10">
        <h2 id="pe-seating-h" className="rv-label mb-3">
          1. Pick a seating
        </h2>
        <ul className="space-y-3">
          {seatings.map((s) => {
            const soldOut = s.sold_out;
            const closed = !s.on_sale;
            const selected = s.id === seatingId;
            const prices = s.packages.map((p) => p.price_cents);
            const priceText = prices.length
              ? Math.min(...prices) === Math.max(...prices)
                ? `${money(prices[0], { short: true })} per guest`
                : `From ${money(Math.min(...prices), { short: true })} per guest`
              : "";
            const title = s.packages.length === 1 ? s.packages[0].name : s.name;
            const when = `${dateLong(s.date)} · ${seatingTimes(s.start_min, s.end_min)}`;
            const body = (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="text-lg leading-snug" style={{ fontFamily: "var(--font-display)" }}>
                    {title}
                  </h3>
                  {priceText && <p className="text-[15px] font-medium whitespace-nowrap">{priceText}</p>}
                </div>
                <p className="text-sm mt-1 opacity-85">
                  {when}
                  {s.packages.length === 1 && s.packages[0].name !== s.name ? ` · ${s.name}` : ""}
                </p>
                {s.packages.length === 1 && s.packages[0].tagline && <p className="text-[15px] mt-2 italic opacity-90">{s.packages[0].tagline}</p>}
                {s.packages.length === 1 && s.packages[0].includes.length > 0 && (
                  <div className="mt-2">
                    <p className="sr-only">What&apos;s included:</p>
                    <ul className="text-sm space-y-1 list-disc pl-5 opacity-90">
                      {s.packages[0].includes.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {s.note && <p className="text-sm mt-2 opacity-80 whitespace-pre-line">{s.note}</p>}
              </>
            );
            return (
              <li key={s.id}>
                {soldOut || closed ? (
                  <div className="rv-card" data-soldout="true">
                    <span className="rv-badge mb-2" style={{ color: "var(--rv-warn)" }}>
                      {closed ? "No longer on sale" : "Sold out"}
                    </span>
                    {body}
                    {soldOut && !closed && (
                      <button type="button" className="rv-btn rv-btn-ghost mt-4" onClick={() => openWaitlist(s, "either")}>
                        Join the waitlist
                      </button>
                    )}
                  </div>
                ) : (
                  <SelectCard selected={selected} onSelect={() => pickSeating(s)} chooseLabel={`Choose ${title}, ${when}`}>
                    {body}
                  </SelectCard>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {seating && (
        <section ref={kindRef} aria-labelledby="pe-kind-h" className="rv-step mb-10 scroll-mt-24">
          {/* Packages, when a seating sells more than one */}
          {packages.length > 1 && (
            <div className="mb-8">
              <h2 className="rv-label mb-3">Pick a package</h2>
              <ul className="space-y-3">
                {packages.map((p) => (
                  <li key={p.id}>
                    <SelectCard selected={pkg?.id === p.id} onSelect={() => setPackageId(p.id)} chooseLabel={`Choose ${p.name}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                        <h3 className="text-lg" style={{ fontFamily: "var(--font-display)" }}>
                          {p.name}
                        </h3>
                        <p className="text-[15px] font-medium whitespace-nowrap">{money(p.price_cents, { short: true })} per guest</p>
                      </div>
                      {p.tagline && <p className="text-[15px] mt-1 italic opacity-90">{p.tagline}</p>}
                      {p.includes.length > 0 && (
                        <ul className="text-sm mt-2 space-y-1 list-disc pl-5 opacity-90">
                          {p.includes.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      )}
                    </SelectCard>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <h2 id="pe-kind-h" className="rv-label mb-3">
            2. General admission or a table
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {ga && (
              <div>
                {gaOpen ? (
                  <button type="button" className="rv-card h-full" aria-pressed={kind === "ga"} onClick={() => setKind("ga")}>
                    <span className="block text-[17px]" style={{ fontFamily: "var(--font-display)" }}>
                      General admission
                    </span>
                    {ga.rooms.length > 0 && <span className="block text-sm mt-1 opacity-85">Sit or stand in: {ga.rooms.join(", ")}</span>}
                    <span className="block text-sm mt-1 opacity-85">No assigned seat. First come, first served.</span>
                    {feeWords(ga.fee) && <span className="block text-sm mt-1 font-medium">Plus a {feeWords(ga.fee)}</span>}
                    {ga.remaining <= 10 && (
                      <span className="block text-sm mt-1" style={{ color: "var(--rv-warn)" }}>
                        {ga.remaining} ticket{ga.remaining === 1 ? "" : "s"} left
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="rv-card h-full" data-soldout="true">
                    <span className="rv-badge mb-2" style={{ color: "var(--rv-warn)" }}>
                      Sold out
                    </span>
                    <span className="block text-[17px]" style={{ fontFamily: "var(--font-display)" }}>
                      General admission
                    </span>
                    <button type="button" className="rv-link text-sm mt-2" onClick={() => openWaitlist(seating, "ga")}>
                      Join the waitlist
                    </button>
                  </div>
                )}
              </div>
            )}
            {seating.tables_offered && (
              <div>
                {tablesOpen ? (
                  <button type="button" className="rv-card h-full" aria-pressed={kind === "table"} onClick={() => setKind("table")}>
                    <span className="block text-[17px]" style={{ fontFamily: "var(--font-display)" }}>
                      Reserve a table
                    </span>
                    <span className="block text-sm mt-1 opacity-85">A table held for your group.</span>
                    {tableSizeWords && <span className="block text-sm mt-1 opacity-85">{tableSizeWords} Each table comes with a ticket for every seat.</span>}
                    {(() => {
                      // The table fee, when every free table has the same one.
                      const fees = Array.from(new Set(seating.tables.map((t) => feeWords(t.fee))));
                      return fees.length === 1 && fees[0] ? <span className="block text-sm mt-1 font-medium">Plus a {fees[0]}</span> : null;
                    })()}
                  </button>
                ) : (
                  <div className="rv-card h-full" data-soldout="true">
                    <span className="rv-badge mb-2" style={{ color: "var(--rv-warn)" }}>
                      Sold out
                    </span>
                    <span className="block text-[17px]" style={{ fontFamily: "var(--font-display)" }}>
                      Tables
                    </span>
                    <button type="button" className="rv-link text-sm mt-2" onClick={() => openWaitlist(seating, "table")}>
                      Join the waitlist
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {kind === "table" && (
            <div className="rv-step mt-6">
              <h3 className="text-sm mb-1">Pick a table</h3>
              <p className="text-sm opacity-85 mb-3">Each table is sold whole. The price covers a ticket for every seat.</p>
              {tableGroups.map((g) => {
                const fixed = g.min === g.max;
                return (
                  <div key={`${g.min}-${g.max}`} className="mb-4">
                    <p className="text-[15px] font-medium mb-2">
                      {fixed
                        ? `Table for ${g.max}: seats ${g.max} and comes with ${g.max} tickets`
                        : `Table for ${g.min} to ${g.max}: one ticket per guest`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {g.tables.map((t) => (
                        <Choice
                          key={t.table_id}
                          pressed={tableId === t.table_id}
                          onClick={() => setTableId(t.table_id)}
                          className="!whitespace-normal !justify-start text-left"
                        >
                          <span className="flex flex-col items-start py-0.5">
                            <span className="font-medium">{t.name}</span>
                            <span className="text-xs opacity-85">{fixed ? `${g.max} tickets` : `${g.min} to ${g.max} guests`}</span>
                            {feeWords(t.fee) && <span className="text-xs opacity-85">Plus a {feeWords(t.fee)}</span>}
                          </span>
                        </Choice>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(kind === "ga" || (kind === "table" && !!table && !tableFixed)) && (
            <div className="rv-step mt-6">
              <h3 className="text-sm mb-2">How many guests?</h3>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <Stepper value={party} min={partyMin} max={partyMax} onChange={setParty} label="Number of guests" />
                <p className="text-sm opacity-85">
                  {kind === "ga"
                    ? `Up to ${partyMax} ticket${partyMax === 1 ? "" : "s"} per booking.`
                    : `${table?.name} seats ${partyMin} to ${partyMax}.`}
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── 3. Details ── */}
      {choiceReady && (
        <section ref={detailsRef} aria-labelledby="pe-details-h" className="rv-step mb-10 scroll-mt-24">
          <h2 id="pe-details-h" className="rv-label mb-4">
            3. Your details
          </h2>
          <GuestIdentity
            key={seating?.id}
            ref={who}
            idPrefix="pe"
            company={company}
            renderedAt={renderedAt.current}
            onReady={setIdentityReady}
            seatingId={seating?.id ?? null}
            atLimitMessage={
              pending && seating && pending.seatingId === seating.id
                ? `You have an unfinished booking for ${seating.name} from this browser. Nothing has been charged. Finish paying, or cancel it and start over.`
                : `You already have a booking for ${seating?.name ?? "this seating"}. Use the link in your confirmation email to see it, or message us from it. If you started a booking and didn't finish paying, it is released after ${booking.hold_minutes} minutes.`
            }
            atLimitAction={pending && seating && pending.seatingId === seating.id ? heldActions("details") : null}
          />
          {released?.where === "details" && <ReleasedNote text={released.text} />}
        </section>
      )}

      {/* ── 4. Review ── */}
      {choiceReady && identityReady && seating && pkg && (
        <section aria-labelledby="pe-review-h" className="rv-step mb-6">
          <h2 id="pe-review-h" className="rv-label mb-3">
            4. Review
          </h2>
          <div className="p-4" style={{ borderLeft: "2px solid var(--rv-accent)", background: "var(--rv-soft)" }}>
            <p className="leading-snug">
              {booking.title} · {dateLong(seating.date)} · {seatingTimes(seating.start_min, seating.end_min)}
            </p>
            <p className="text-sm mt-1 opacity-90">
              {pkg.name} · {kind === "ga" ? "General admission" : table?.name} · party of {party}
            </p>

            {quoteLoading && !quote ? (
              <div className="mt-4">
                <Loading label="Working out your total" />
                <SkeletonRow count={1} w={220} h={70} />
              </div>
            ) : quoteError ? (
              <ErrorNote>{quoteError}</ErrorNote>
            ) : quote ? (
              <div className={quoteLoading ? "opacity-60 transition-opacity" : ""}>
                <table className="w-full mt-4 text-[15px]">
                  <caption className="sr-only">Price</caption>
                  <tbody>
                    {quote.lines.map((l, i) => (
                      <tr key={`${l.kind}-${i}`}>
                        <th scope="row" className="text-left font-normal py-1 pr-4">
                          {l.label}
                        </th>
                        <td className="text-right py-1 tabular-nums">{money(l.cents)}</td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: "1px solid var(--rv-line)" }}>
                      <th scope="row" className="text-left pt-2 pr-4 font-medium">
                        Total
                      </th>
                      <td className="text-right pt-2 tabular-nums font-medium">{money(quote.total_cents)}</td>
                    </tr>
                  </tbody>
                </table>
                {!quote.available && (
                  <div className="mt-3" role="alert">
                    <p className="text-[15px]" style={{ color: "#F0A090" }}>
                      {quote.message || "Sorry, that's no longer available."}
                    </p>
                    <button type="button" className="rv-link text-sm mt-2" onClick={() => openWaitlist(seating, kind ?? undefined)}>
                      Join the waitlist
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {booking.refund_cutoff_words && (
            <p className="text-sm mt-4 opacity-85 leading-relaxed">
              You can cancel for a refund until {booking.refund_cutoff_words}
              {booking.cancellation_fee_cents > 0 ? `, less a ${money(booking.cancellation_fee_cents, { short: true })} per guest cancellation fee` : ""}
              . After that, nothing is refunded.
            </p>
          )}

          <ErrorNote>{payError}</ErrorNote>
          {pendingHoldError && pending && pending.seatingId === seating.id ? (
            heldActions("review")
          ) : (
            resumeHref && (
              <a className="rv-btn mt-3" href={resumeHref}>
                Finish paying for that booking
              </a>
            )
          )}
          {paidAfterAll && (
            <a className="rv-btn mt-3" href={paidAfterAll}>
              See your booking
            </a>
          )}
          {released?.where === "review" && <ReleasedNote text={released.text} />}
          {payWaitlist && (
            <button type="button" className="rv-btn rv-btn-ghost mt-3" onClick={() => openWaitlist(seating, kind ?? undefined)}>
              Join the waitlist
            </button>
          )}

          <div className="mt-6">
            <button
              type="button"
              className="rv-btn w-full sm:w-auto min-w-[200px]"
              disabled={!quote || !quote.available || quoteLoading || !booking.payments_ready}
              onClick={review}
            >
              Next
            </button>
          </div>
        </section>
      )}

      {/* ── 5. Policies, then Stripe ── */}
      <Modal
        open={policiesOpen}
        onClose={() => !paying && setPoliciesOpen(false)}
        title="Before you pay"
        footer={
          <div className="flex flex-col gap-4">
            <label className="flex items-start gap-3 cursor-pointer text-[15px]">
              <input
                type="checkbox"
                className="mt-1 w-5 h-5 shrink-0 accent-[#C97D5A]"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              <span>I&apos;ve read and agree to these policies</span>
            </label>
            <button type="button" className="rv-btn w-full" disabled={!agreed || paying} onClick={pay}>
              {paying ? "Taking you to payment…" : quote ? `Continue to payment · ${money(quote.total_cents)}` : "Continue to payment"}
            </button>
          </div>
        }
      >
        {booking.test_mode && <TestModeBanner className="mb-4" />}
        {seating && pkg && (
          <p className="text-sm opacity-85 mb-3">
            {booking.title} · {pkg.name} · {dateLong(seating.date)}, {seatingTimes(seating.start_min, seating.end_min)} ·{" "}
            {kind === "ga" ? "General admission" : table?.name} · party of {party}
          </p>
        )}
        {booking.policies.length ? (
          <ul className="space-y-3 list-disc pl-5 leading-relaxed">
            {booking.policies.map((p, i) => (
              <li key={i} className="whitespace-pre-line">
                {p}
              </li>
            ))}
          </ul>
        ) : (
          <p className="opacity-80">No special policies.</p>
        )}
        <p className="text-sm mt-4 opacity-85 leading-relaxed">
          You&apos;ll pay on Stripe&apos;s secure checkout page. We hold your spot for {booking.hold_minutes} minutes while you pay. Questions?
          Email{" "}
          <a className="rv-link" href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </Modal>

      <WaitlistModal open={!!waitlist} target={waitlist} onClose={() => setWaitlist(null)} />
    </div>
  );
}

function ReleasedNote({ text }: { text: string }) {
  return (
    <p className="mt-3 mb-6 p-3 text-sm" role="status" style={{ border: "1px solid var(--rv-ok)", background: "var(--rv-soft)" }}>
      {text}
    </p>
  );
}

/**
 * A card with a lot of text (a seating or package). The whole card can be
 * tapped; for keyboards and screen readers the choice is the one button inside,
 * so the card's lists stay real lists.
 */
function SelectCard({
  selected,
  onSelect,
  chooseLabel,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  chooseLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rv-card cursor-pointer" data-selectable="true" data-selected={selected} onClick={onSelect}>
      {children}
      <button
        type="button"
        className={`rv-btn mt-4 ${selected ? "" : "rv-btn-ghost"}`}
        aria-pressed={selected}
        aria-label={chooseLabel}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        {selected ? (
          <>
            <Check size={14} aria-hidden="true" /> Selected
          </>
        ) : (
          "Choose"
        )}
      </button>
    </div>
  );
}
