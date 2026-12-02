"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Clock } from "lucide-react";
import type { CancelPreview, ClosedReservation, GuestPayment, GuestReservation, OpenReservation, ReduceOption } from "@/lib/reserve/types";
import { barClock, CONTACT_EMAIL, money, timesLabelWords } from "@/lib/reserve/format";
import TestModeBanner from "@/components/reserve/TestModeBanner";
import ReleaseHoldButton, { GONE_CODES, PAID_CODES } from "@/components/reserve/ReleaseHold";
import { api, ApiError, Choice, ErrorNote, GENERIC_ERROR, Loading, Modal } from "@/components/reserve/ui";

/**
 * The guest page's paid-event pieces (build 01, sections 4.6 and 7): payment
 * summary, "Confirming your payment", cancel with the refund preview, and a
 * smaller party with the move-to-general-admission warning. Every amount and
 * every refund sentence comes from the Bible.
 */

/**
 * One refund in plain words. Only a refund Stripe confirmed is "refunded"; a
 * pending one is being processed, and a failed one is never shown as refunded.
 */
function refundWords(r: { amount_cents: number; status: string }): string {
  if (r.status === "succeeded") return `Refunded ${money(r.amount_cents)}`;
  if (r.status === "failed") return `Refund of ${money(r.amount_cents)} is being processed; we'll follow up`;
  return `Refund of ${money(r.amount_cents)} is being processed`;
}

function whenShort(ts: string): string {
  const iso = /Z|[+-]\d\d:?\d\d$/.test(ts) ? ts : `${ts.replace(" ", "T")}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" }).format(d);
}

// ── Payment summary ───────────────────────────────────────────────────────────

export function PaymentSummary({ payment }: { payment: GuestPayment }) {
  const paid = !payment.pending && payment.status !== "expired";
  return (
    <section className="mb-10" aria-labelledby="rv-pay-h">
      <h2 id="rv-pay-h" className="rv-label mb-3">
        {paid ? "Payment" : "Price"}
      </h2>
      <div className="p-4" style={{ border: "1px solid var(--rv-line)", background: "var(--rv-soft)" }}>
        <p className="text-lg leading-snug" style={{ fontFamily: "var(--font-display)" }}>
          {payment.package.name}
        </p>
        {payment.package.tagline && <p className="text-[15px] italic opacity-90 mt-1">{payment.package.tagline}</p>}
        {payment.package.includes.length > 0 && (
          <div className="mt-2">
            <p className="sr-only">What&apos;s included:</p>
            <ul className="text-sm space-y-1 list-disc pl-5 opacity-90">
              {payment.package.includes.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        <table className="w-full mt-4 text-[15px]">
          <caption className="sr-only">{paid ? "What you paid" : "What this booking costs"}</caption>
          <tbody>
            {payment.lines.map((l, i) => (
              <tr key={`${l.kind}-${i}`}>
                <th scope="row" className="text-left font-normal py-1 pr-4">
                  {l.label}
                </th>
                <td className="text-right py-1 tabular-nums">{money(l.cents)}</td>
              </tr>
            ))}
            {paid && (
              <tr style={{ borderTop: "1px solid var(--rv-line)" }}>
                <th scope="row" className="text-left pt-2 pr-4 font-medium">
                  Total paid
                </th>
                <td className="text-right pt-2 tabular-nums font-medium">{money(payment.total_paid_cents)}</td>
              </tr>
            )}
            {payment.refunded_cents > 0 && payment.refunds.length > 0 && payment.refunds.every((r) => r.status === "succeeded") && (
              <tr>
                <th scope="row" className="text-left py-1 pr-4 font-normal">
                  Refunded so far
                </th>
                <td className="text-right py-1 tabular-nums">{money(payment.refunded_cents)}</td>
              </tr>
            )}
          </tbody>
        </table>
        {!paid && payment.status !== "expired" && <p className="text-sm mt-2 opacity-85">Not paid yet.</p>}

        {payment.refunds.length > 0 && (
          <div className="mt-3 text-sm opacity-90">
            <p className="mb-1">Refunds</p>
            <ul className="space-y-0.5">
              {payment.refunds.map((r, i) => (
                <li key={i}>
                  {whenShort(r.created_at) ? `${whenShort(r.created_at)} · ` : ""}
                  {refundWords(r)}
                </li>
              ))}
            </ul>
            <p className="mt-2 opacity-80">Refunds take several business days to appear on your card.</p>
          </div>
        )}
      </div>
    </section>
  );
}

// ── Status ────────────────────────────────────────────────────────────────────

export function PaidStatusBanner({ view }: { view: OpenReservation }) {
  if (view.status === "guest_confirmed") {
    return (
      <div className="p-4 text-white" style={{ background: "#3F7F4E" }} role="status">
        <p className="font-medium tracking-wide flex items-center gap-2">
          <Check size={16} aria-hidden="true" /> Confirmed — see you soon
        </p>
      </div>
    );
  }
  return (
    <div className="p-4" style={{ border: "2px solid var(--rv-ok)" }} role="status">
      <p className="font-medium tracking-wide flex items-center gap-2">
        <Check size={16} aria-hidden="true" /> Paid — you&apos;re booked
      </p>
      <p className="text-sm mt-1 opacity-90">We&apos;ve emailed you a confirmation. Please confirm on the day of the event.</p>
    </div>
  );
}

// ── Waiting for the payment ───────────────────────────────────────────────────

const CONFIRM_POLL_MS = 2_000;
const CONFIRM_POLL_FOR_MS = 20_000;

/**
 * A booking whose payment hasn't been confirmed by Stripe yet. Back from a
 * successful checkout: "Confirming your payment" and a short poll (the return
 * link is never taken as proof of payment). Otherwise: go back to pay, or
 * release the spot (unpaid holds only; the Bible refuses anything paid).
 */
export function PendingPayment({
  view,
  token,
  checkout,
  refresh,
  setView,
  eventHref,
}: {
  view: OpenReservation;
  token: string;
  checkout: "success" | "cancelled" | null;
  refresh: () => Promise<void>;
  setView: (v: GuestReservation) => void;
  eventHref: string;
}) {
  const payment = view.payment!;
  const [waiting, setWaiting] = useState(checkout === "success");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > CONFIRM_POLL_FOR_MS) {
        clearInterval(timer);
        setWaiting(false);
        return;
      }
      refresh();
    }, CONFIRM_POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, refresh]);

  const release = (
    <ReleaseHoldButton
      token={token}
      label="Cancel this booking"
      onDone={(out) => {
        setError("");
        if (out.view) setView(out.view);
        else void refresh();
      }}
      onRefused={(e) => {
        const code = typeof e.body.code === "string" ? e.body.code : "";
        // Paid after all, or already let go: show the booking as it is now, with the Bible's sentence.
        if (PAID_CODES.includes(code) || GONE_CODES.includes(code)) {
          setError(e.message);
          void refresh();
          return true;
        }
        return false;
      }}
    />
  );

  if (checkout === "success") {
    return (
      <div className="p-4" style={{ border: "1px solid var(--rv-warn)", background: "var(--rv-soft)" }} role="status" aria-live="polite">
        <p className="font-medium tracking-wide flex items-center gap-2">
          <Clock size={16} aria-hidden="true" /> Confirming your payment
        </p>
        {waiting ? (
          <>
            <Loading label="Checking your payment" />
            <p className="text-sm mt-1 opacity-90">This usually takes a few seconds. Please keep this page open.</p>
          </>
        ) : (
          <>
            <p className="text-sm mt-1 opacity-90">
              We haven&apos;t heard back from the payment page yet. If you paid, this page will update on its own, and we&apos;ll email
              your confirmation. If it doesn&apos;t update in a few minutes, email{" "}
              <a className="rv-link" href={`mailto:${CONTACT_EMAIL}`}>
                {CONTACT_EMAIL}
              </a>
              .
            </p>
            <button type="button" className="rv-btn rv-btn-ghost mt-3" onClick={() => setWaiting(true)}>
              Check again
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="p-4" style={{ border: "1px solid var(--rv-warn)", background: "var(--rv-soft)" }} role="status">
      <p className="font-medium tracking-wide flex items-center gap-2">
        <Clock size={16} aria-hidden="true" /> {checkout === "cancelled" ? "You didn't finish paying" : "Waiting for your payment"}
      </p>
      {payment.checkout_url ? (
        <>
          <p className="text-sm mt-1 opacity-90">
            Nothing has been charged. We&apos;re holding your spot{payment.hold_expires_at ? ` until ${barClock(payment.hold_expires_at)}` : ""}.
            After that it goes back on sale.
          </p>
          <div className="mt-3 flex flex-col sm:flex-row gap-2">
            <a className="rv-btn" href={payment.checkout_url}>
              Finish paying
            </a>
            {release}
          </div>
        </>
      ) : (
        <>
          <p className="text-sm mt-1 opacity-90">Your hold has run out, so the spot is going back on sale. Nothing has been charged.</p>
          <div className="mt-3 flex flex-col sm:flex-row gap-2">
            <Link className="rv-btn" href={eventHref}>
              Start again
            </Link>
            {release}
          </div>
        </>
      )}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

// ── Closed paid booking ───────────────────────────────────────────────────────

export function ClosedPaid({ view, eventHref }: { view: ClosedReservation; eventHref: string }) {
  const payment = view.payment!;
  const name = view.first_name ? `, ${view.first_name}` : "";
  if (view.hold_expired && view.released_by_guest) {
    return (
      <div className="py-16 rv-step text-center" role="status">
        {payment.test_mode && <TestModeBanner className="mb-6 text-left" />}
        <h1 className="rv-h2 text-3xl mb-4">Released. Nothing was charged.</h1>
        <p className="opacity-90 mb-8 max-w-md mx-auto">Your spot is back on sale. If you&apos;d still like to come, you can book again.</p>
        <Link href={eventHref} className="rv-btn">
          Back to tickets
        </Link>
      </div>
    );
  }
  if (view.hold_expired) {
    return (
      <div className="py-16 rv-step text-center">
        {payment.test_mode && <TestModeBanner className="mb-6 text-left" />}
        <h1 className="rv-h2 text-3xl mb-4">This booking wasn&apos;t finished{name}.</h1>
        <p className="opacity-90 mb-8 max-w-md mx-auto">
          The payment wasn&apos;t completed in time, so we let the spot go. Nothing was charged.
        </p>
        <Link href={eventHref} className="rv-btn">
          Start again
        </Link>
      </div>
    );
  }
  const staff = view.status === "cancelled" && view.cancelled_by === "staff";
  return (
    <div className="py-12 rv-step">
      {payment.test_mode && <TestModeBanner className="mb-6" />}
      <div className="text-center mb-8">
        <h1 className="rv-h2 text-3xl mb-4">{staff ? `We're sorry${name}.` : `Thanks${name}.`}</h1>
        <p className="opacity-90">
          {view.status === "cancelled" ? (staff ? "We had to cancel this booking." : "This booking was cancelled.") : "This booking has passed."}
        </p>
        {staff && view.reason?.trim() && (
          <p
            className="opacity-90 mt-4 max-w-md mx-auto whitespace-pre-line"
            style={{ borderLeft: "2px solid var(--rv-accent)", paddingLeft: 12, textAlign: "left" }}
          >
            {view.reason}
          </p>
        )}
      </div>
      <PaymentSummary payment={payment} />
      <p className="text-sm opacity-80 text-center">
        Questions about a refund? Email{" "}
        <a className="rv-link" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        .
      </p>
    </div>
  );
}

// ── Seating line for the details list ─────────────────────────────────────────

export function seatingWords(payment: GuestPayment): string {
  return timesLabelWords(payment.seating.times_label);
}

// ── Cancel with the refund preview ────────────────────────────────────────────

export function PaidCancelButton({
  base,
  payment,
  onCancel,
  busy,
}: {
  base: string;
  payment: GuestPayment;
  onCancel: (reason: string) => Promise<boolean>;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<CancelPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function show() {
    setOpen(true);
    setError("");
    setPreview(payment.cancel_preview);
    setLoading(true);
    try {
      // The amounts right now (the cutoff may have just passed).
      setPreview(await api<CancelPreview>(`${base}/cancel-preview`));
    } catch (e) {
      if (!payment.cancel_preview) setError(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setLoading(false);
    }
  }

  const refund = preview?.refund_cents ?? 0;
  const confirmLabel = !preview
    ? "Cancel booking"
    : preview.pending
      ? "Cancel booking"
      : refund > 0
        ? `Cancel and refund ${money(refund)}`
        : "Cancel without a refund";

  return (
    <>
      <button type="button" className="rv-btn rv-btn-ghost" onClick={show}>
        Cancel booking
      </button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        size="sm"
        title="Cancel this booking?"
        footer={
          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
            <button type="button" className="rv-btn rv-btn-ghost" onClick={() => setOpen(false)} disabled={busy}>
              Keep it
            </button>
            <button
              type="button"
              className="rv-btn"
              style={{ background: "#B4533F" }}
              disabled={busy || loading || !preview}
              onClick={async () => {
                if (await onCancel(reason.trim())) setOpen(false);
              }}
            >
              {busy ? "Cancelling…" : confirmLabel}
            </button>
          </div>
        }
      >
        {loading && !preview ? (
          <p role="status">Working out your refund…</p>
        ) : preview ? (
          <div className="mb-5" aria-live="polite">
            {preview.pending ? (
              <p className="text-[15px]">{preview.message}</p>
            ) : preview.before_cutoff ? (
              <>
                <table className="w-full text-[15px]">
                  <caption className="sr-only">Your refund</caption>
                  <tbody>
                    <tr>
                      <th scope="row" className="text-left font-medium py-1 pr-4">
                        We refund
                      </th>
                      <td className="text-right py-1 tabular-nums font-medium">{money(preview.refund_cents)}</td>
                    </tr>
                    {preview.kept_cents > 0 && (
                      <tr>
                        <th scope="row" className="text-left font-normal py-1 pr-4">
                          We keep
                        </th>
                        <td className="text-right py-1 tabular-nums">{money(preview.kept_cents)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
                {preview.kept_words && <p className="text-sm mt-2 opacity-90">What we keep: {preview.kept_words}.</p>}
                <p className="text-sm mt-2 opacity-90">Refunds take several business days to appear on your card.</p>
              </>
            ) : (
              <div className="p-3" style={{ border: "1px solid var(--rv-warn)" }}>
                <p className="font-medium">Nothing is refunded.</p>
                <p className="text-sm mt-1 opacity-90">{preview.message}</p>
              </div>
            )}
          </div>
        ) : null}
        <ErrorNote>{error}</ErrorNote>
        <label htmlFor="rv-cancel-reason" className="block text-sm mb-1.5">
          Reason <span className="opacity-60">(optional)</span>
        </label>
        <textarea id="rv-cancel-reason" className="rv-input min-h-[88px]" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </>
  );
}

// ── A smaller party ───────────────────────────────────────────────────────────

export function PaidPartyButton({
  view,
  base,
  setView,
  onDone,
}: {
  view: OpenReservation;
  base: string;
  setView: (v: GuestReservation) => void;
  onDone: (message: string) => void;
}) {
  const payment = view.payment!;
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState<number | null>(null);
  const [preview, setPreview] = useState<ReduceOption | null>(null);
  const [loading, setLoading] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const options = payment.can_reduce ? payment.reduce_options ?? [] : [];

  function show() {
    setOpen(true);
    setSize(null);
    setPreview(null);
    setUnderstood(false);
    setError("");
  }

  async function pick(n: number) {
    setSize(n);
    setUnderstood(false);
    setError("");
    setPreview(options.find((o) => o.party_size === n) ?? null);
    setLoading(true);
    try {
      setPreview(await api<ReduceOption>(`${base}/party-preview?party=${n}`));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    if (!preview || preview.blocked || size === null) return;
    if (preview.move_to_ga && !understood) return;
    setBusy(true);
    setError("");
    try {
      const v = await api<GuestReservation>(`${base}/party`, {
        method: "POST",
        body: { party_size: size, paid: true, ...(preview.move_to_ga ? { confirm_move_to_ga: true } : {}) },
      });
      setView(v);
      setOpen(false);
      const refund = preview.refund_cents ?? 0;
      onDone(
        `Your party is now ${size}${preview.move_to_ga ? " in general admission" : ""}${refund > 0 ? `. We're refunding ${money(refund)}, which takes several business days to appear` : ""}`,
      );
    } catch (e) {
      if (e instanceof ApiError && e.body.preview && typeof e.body.preview === "object") {
        // The Bible re-checked (general admission may have just filled): show what it says now.
        setPreview(e.body.preview as ReduceOption);
        setUnderstood(false);
      }
      setError(e instanceof ApiError ? e.message : GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  }

  const canSave = !!preview && !preview.blocked && !loading && (!preview.move_to_ga || understood);

  return (
    <>
      <button type="button" className="rv-btn rv-btn-ghost" onClick={show}>
        Change party size
      </button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        size="sm"
        title="Change party size"
        footer={
          options.length > 0 && preview && !preview.blocked ? (
            <button type="button" className="rv-btn w-full" disabled={!canSave || busy} onClick={save}>
              {busy
                ? "Saving…"
                : preview.move_to_ga
                  ? `Move to general admission${preview.refund_cents ? ` · refund ${money(preview.refund_cents)}` : ""}`
                  : `Change to ${size} guest${size === 1 ? "" : "s"}${preview.refund_cents ? ` · refund ${money(preview.refund_cents)}` : ""}`}
            </button>
          ) : undefined
        }
      >
        <p className="text-sm opacity-85 mb-4">
          Your party is {view.party_size} ({payment.space}).
        </p>

        {options.length > 0 ? (
          <>
            <h3 className="text-sm mb-2">Make it smaller</h3>
            <div className="flex flex-wrap gap-2" role="group" aria-label="New party size">
              {options.map((o) => (
                <Choice key={o.party_size} pressed={size === o.party_size} onClick={() => pick(o.party_size)}>
                  {o.party_size} guest{o.party_size === 1 ? "" : "s"}
                </Choice>
              ))}
            </div>
          </>
        ) : !payment.before_cutoff ? (
          <p className="text-[15px]">
            It&apos;s after the refund cutoff{payment.refund_cutoff_words ? ` (${payment.refund_cutoff_words})` : ""}, so the party can&apos;t be
            made smaller online. Please message us below.
          </p>
        ) : null}

        {size !== null && (
          <div className="mt-5 rv-step" aria-live="polite">
            {loading && !preview ? (
              <p role="status">Working out your refund…</p>
            ) : preview?.blocked ? (
              <div className="p-3 text-[15px]" style={{ border: "1px solid var(--rv-warn)" }} role="alert">
                {preview.ga_full && <p className="font-medium mb-1">General admission is full.</p>}
                {preview.add_guests && <p className="font-medium mb-1">Adding guests isn&apos;t done online.</p>}
                <p>{preview.message}</p>
              </div>
            ) : preview?.move_to_ga ? (
              <div className="p-3" style={{ border: "1px solid var(--rv-warn)", background: "color-mix(in srgb, var(--rv-warn) 12%, transparent)" }}>
                <p className="font-medium">You will lose your table.</p>
                <p className="text-[15px] mt-1">{preview.message}</p>
                <label className="flex items-start gap-3 mt-3 cursor-pointer text-[15px]">
                  <input
                    type="checkbox"
                    className="mt-1 w-5 h-5 shrink-0 accent-[#C97D5A]"
                    checked={understood}
                    onChange={(e) => setUnderstood(e.target.checked)}
                  />
                  <span>I understand. Move us to general admission.</span>
                </label>
              </div>
            ) : preview ? (
              <p className="text-[15px]">{preview.message}</p>
            ) : null}
          </div>
        )}

        <ErrorNote>{error}</ErrorNote>

        <p className="text-sm mt-5 opacity-85">{payment.add_guests_message || "To add guests, please message us from this page and we will help."}</p>
      </Modal>
    </>
  );
}
