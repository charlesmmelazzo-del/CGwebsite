"use client";

import { forwardRef, useImperativeHandle, useState, type ReactNode } from "react";
import type { MaskedGuest, NewGuest } from "@/lib/reserve/types";
import { isEmail, isUsPhone } from "@/lib/reserve/format";
import { api, ApiError, ErrorNote, GENERIC_ERROR } from "./ui";

/**
 * "Your details" for paid event tickets and the waitlist: the same returning-
 * guest lookup as the Reserve page (email or phone → "Welcome back" with the
 * details on file, or the full form), as one reusable piece. The Reserve page's
 * own booking flow keeps its inline copy unchanged.
 */

export type GuestIdentityValue = { lookup_token: string } | { guest: NewGuest };

export interface GuestIdentityHandle {
  /** Validates (showing any field errors) and returns what to send, or null. */
  value(): GuestIdentityValue | null;
  /** Back to the email-or-phone question (e.g. the Bible said the lookup expired). */
  reset(): void;
  /** The booking that put the guest at their limit is gone (e.g. they released their unpaid hold): carry on. */
  clearLimit(): void;
}

type Identity =
  | { kind: "ask" }
  | { kind: "match"; masked: MaskedGuest; lookupToken: string; value: string; atLimit: boolean }
  | { kind: "new" };

const EMPTY: NewGuest = { first_name: "", last_name: "", email: "", phone: "" };

const GuestIdentity = forwardRef<
  GuestIdentityHandle,
  {
    /** Prefix for element ids, so two copies can share a page. */
    idPrefix: string;
    /** Honeypot value and form render time, checked by the lookup route. */
    company: string;
    renderedAt: number;
    /** Told whether the guest is past the email-or-phone question (and not blocked by atLimitMessage). */
    onReady?: (ready: boolean) => void;
    /** Paid events: the seating being booked, so the lookup can say the guest already has a booking there. */
    seatingId?: number | null;
    /** Shown instead of carrying on when the lookup says the guest is at their limit (seatingId set). */
    atLimitMessage?: string;
    /** Shown under atLimitMessage (e.g. "Finish paying" / "Cancel it and start over" for this browser's own unpaid hold). */
    atLimitAction?: ReactNode;
  }
>(function GuestIdentity({ idPrefix, company, renderedAt, onReady, seatingId, atLimitMessage, atLimitAction }, ref) {
  const [identity, setIdentityState] = useState<Identity>({ kind: "ask" });
  const [lookupValue, setLookupValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [form, setForm] = useState<NewGuest>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof NewGuest, string>>>({});

  const blocked = (i: Identity) => i.kind === "match" && i.atLimit && !!atLimitMessage;
  function setIdentity(next: Identity) {
    setIdentityState(next);
    onReady?.(next.kind !== "ask" && !blocked(next));
  }

  useImperativeHandle(ref, () => ({
    value() {
      if (identity.kind === "match") return blocked(identity) ? null : { lookup_token: identity.lookupToken };
      if (identity.kind !== "new") return null;
      const errs: Partial<Record<keyof NewGuest, string>> = {};
      if (!form.first_name.trim()) errs.first_name = "Enter your first name.";
      if (!form.last_name.trim()) errs.last_name = "Enter your last name.";
      if (!isEmail(form.email)) errs.email = "Enter a valid email address.";
      if (!isUsPhone(form.phone)) errs.phone = "Enter a 10-digit phone number.";
      setErrors(errs);
      if (Object.keys(errs).length) return null;
      return {
        guest: { first_name: form.first_name.trim(), last_name: form.last_name.trim(), email: form.email.trim(), phone: form.phone.trim() },
      };
    },
    reset() {
      setIdentity({ kind: "ask" });
    },
    clearLimit() {
      if (identity.kind === "match" && identity.atLimit) setIdentity({ ...identity, atLimit: false });
    },
  }));

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    const v = lookupValue.trim();
    setLookupError("");
    if (!v) return setLookupError("Enter your email or phone number.");
    if (v.includes("@") ? !isEmail(v) : !isUsPhone(v)) {
      return setLookupError(v.includes("@") ? "That email address doesn't look right." : "Enter a 10-digit phone number, or your email.");
    }
    setBusy(true);
    try {
      const out = await api<{ match?: boolean; masked?: MaskedGuest; lookup_token?: string; at_limit?: boolean }>("/api/reserve/lookup", {
        body: { value: v, company, rendered_at: renderedAt, ...(seatingId ? { seating_id: seatingId } : {}) },
      });
      if (out.match && out.masked && out.lookup_token) {
        setIdentity({ kind: "match", masked: out.masked, lookupToken: out.lookup_token, value: v, atLimit: !!seatingId && out.at_limit === true });
      } else {
        setForm({ ...EMPTY, ...(v.includes("@") ? { email: v } : { phone: v }) });
        setIdentity({ kind: "new" });
      }
    } catch (err) {
      setLookupError(err instanceof ApiError ? err.message : GENERIC_ERROR);
    } finally {
      setBusy(false);
    }
  }

  function notMe() {
    if (identity.kind !== "match") return;
    const { lookupToken, value } = identity;
    setIdentity({ kind: "new" });
    setForm(EMPTY);
    api("/api/reserve/not-me", { body: { lookup_token: lookupToken, value } }).catch(() => {});
  }

  if (identity.kind === "ask") {
    return (
      <form onSubmit={lookup} noValidate className="max-w-md">
        <label htmlFor={`${idPrefix}-lookup`} className="block text-sm mb-2">
          Email or phone number
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id={`${idPrefix}-lookup`}
            className="rv-input flex-1"
            type="text"
            inputMode="email"
            autoComplete="email"
            value={lookupValue}
            onChange={(e) => setLookupValue(e.target.value)}
            aria-invalid={!!lookupError}
            aria-describedby={lookupError ? `${idPrefix}-lookup-err` : undefined}
          />
          <button type="submit" className="rv-btn" disabled={busy}>
            {busy ? "Checking…" : "Continue"}
          </button>
        </div>
        <div id={`${idPrefix}-lookup-err`}>
          <ErrorNote>{lookupError}</ErrorNote>
        </div>
      </form>
    );
  }

  if (identity.kind === "match") {
    return (
      <div className="p-4 max-w-md" style={{ border: "1px solid var(--rv-line)", background: "var(--rv-soft)" }}>
        <p className="text-lg mb-1" style={{ fontFamily: "var(--font-display)" }}>
          Welcome back, {identity.masked.first_initial || "friend"}.
        </p>
        <p className="text-sm opacity-90 leading-relaxed">
          We&apos;ll use the details we have on file: <span className="whitespace-nowrap">{identity.masked.email_hint}</span>
          {identity.masked.email_hint && identity.masked.phone_hint ? " · " : ""}
          <span className="whitespace-nowrap">{identity.masked.phone_hint}</span>
        </p>
        {blocked(identity) && (
          <p className="text-[15px] mt-3 leading-relaxed" role="status">
            {atLimitMessage}
          </p>
        )}
        {blocked(identity) && atLimitAction}
        <button type="button" className="rv-link text-sm mt-3 block" onClick={notMe}>
          That&apos;s not me
        </button>
      </div>
    );
  }

  return (
    <div className="grid sm:grid-cols-2 gap-4 max-w-xl">
      {(
        [
          ["first_name", "First name", "given-name", "text"],
          ["last_name", "Last name", "family-name", "text"],
          ["email", "Email", "email", "email"],
          ["phone", "Phone", "tel", "tel"],
        ] as const
      ).map(([key, label, ac, type]) => (
        <div key={key}>
          <label htmlFor={`${idPrefix}-${key}`} className="block text-sm mb-1.5">
            {label}
          </label>
          <input
            id={`${idPrefix}-${key}`}
            className="rv-input"
            type={type}
            autoComplete={ac}
            required
            value={form[key]}
            onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
            aria-invalid={!!errors[key]}
            aria-describedby={errors[key] ? `${idPrefix}-${key}-err` : undefined}
          />
          {errors[key] && (
            <p id={`${idPrefix}-${key}-err`} className="text-xs mt-1" style={{ color: "#F0A090" }}>
              {errors[key]}
            </p>
          )}
        </div>
      ))}
    </div>
  );
});

export default GuestIdentity;

/** A random id per visit to a form, mixed into the Idempotency-Key on the server. */
export function newSubmissionId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}
