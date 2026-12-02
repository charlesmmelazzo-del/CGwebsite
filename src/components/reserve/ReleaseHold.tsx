"use client";

import { useState } from "react";
import type { ReleaseHoldResult } from "@/lib/reserve/types";
import { api, ApiError, ErrorNote, GENERIC_ERROR, Modal } from "./ui";

/**
 * "Release my spot" for an unpaid hold (paid events): a short confirm, then the
 * Bible expires the Stripe page and gives the spot back. Used on the guest's
 * reservation page and in the booking flow. Only ever called with the
 * reservation token this browser legitimately holds (the guest page's link, or
 * the token the booking flow got when it started that booking).
 *
 * onDone gets the result; onRefused gets a refusal the caller should act on
 * (e.g. "paid": the payment went through after all). Other errors are shown here.
 */
export default function ReleaseHoldButton({
  token,
  where,
  label = "Release my spot",
  confirmLabel = "Release my spot",
  className = "rv-btn rv-btn-ghost",
  onDone,
  onRefused,
}: {
  token: string;
  where?: { website_event_id?: string; seating_id?: number };
  label?: string;
  confirmLabel?: string;
  className?: string;
  onDone: (out: ReleaseHoldResult) => void;
  /** Return true when handled (the dialog closes); otherwise the message is shown in the dialog. */
  onRefused?: (e: ApiError) => boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function go() {
    setBusy(true);
    setError("");
    try {
      const out = await api<ReleaseHoldResult>(`/api/reserve/r/${encodeURIComponent(token)}/release-hold`, {
        method: "POST",
        body: { ...(where ?? {}) },
      });
      setOpen(false);
      onDone(out);
    } catch (e) {
      const err = e instanceof ApiError ? e : null;
      if (err && onRefused?.(err)) {
        setOpen(false);
        return;
      }
      setError(err ? err.message : GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        {label}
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
            <button type="button" className="rv-btn" style={{ background: "#B4533F" }} disabled={busy} onClick={go}>
              {busy ? "Releasing…" : confirmLabel}
            </button>
          </div>
        }
      >
        <p className="text-[15px]">Nothing has been charged. Your spot will be released.</p>
        <ErrorNote>{error}</ErrorNote>
      </Modal>
    </>
  );
}

/** Refusals that mean the guest's payment went through after all: show the booking, don't release. */
export const PAID_CODES = ["paid", "payment_completed"];
/** Refusals that mean there is nothing left to release (the spot is already back on sale). */
export const GONE_CODES = ["hold_expired", "cancelled"];
