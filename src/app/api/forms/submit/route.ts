import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { sendFormNotification } from "@/lib/email";
import { randomUUID } from "crypto";
import { getIp, isRateLimited } from "@/lib/rateLimit";

// POST — accept a form submission from a public visitor
export async function POST(req: NextRequest) {
  const ip = getIp(req);
  if (isRateLimited("forms", ip)) {
    return NextResponse.json({ error: "Too many submissions. Try again later." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid submission" }, { status: 400 });
  }

  // Bot trap: a hidden "website" field real visitors never see or fill in.
  // Answer as if it worked so the bot moves on, but keep nothing.
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return NextResponse.json({ success: true, id: randomUUID() });
  }

  try {
    const checked = checkSubmission(body);
    if ("error" in checked) {
      return NextResponse.json({ error: checked.error }, { status: 400 });
    }
    const { formId, formName, data } = checked;

    // Sanitise: cap data payload size (prevent huge JSON blobs)
    const dataStr = JSON.stringify(data);
    if (dataStr.length > 10_000) {
      return NextResponse.json({ error: "Submission too large" }, { status: 413 });
    }

    const id = randomUUID();

    const resolvedName = formName || formId;

    // Persist the submission. If this fails, surface a real error to the visitor
    // instead of a false "Thank you" — otherwise the inquiry is lost silently.
    try {
      const sb = getSupabaseAdmin();
      const { error } = await sb.from("form_submissions").insert({
        id,
        form_id:      formId,
        form_name:    resolvedName,
        data,
        submitted_at: new Date().toISOString(),
      });
      if (error) throw error;
    } catch (dbErr) {
      console.error("[forms/submit] DB error:", dbErr);
      return NextResponse.json(
        { error: "We couldn't save your submission. Please try again or contact us directly." },
        { status: 500 }
      );
    }

    // Fire-and-forget email — never blocks or fails the response. The submission
    // is already saved above, so an email failure doesn't lose data, but log it
    // loudly so a misconfigured mailer is noticed.
    sendFormNotification(resolvedName, data).catch((err) =>
      console.error("[forms/submit] Email notification FAILED (submission was saved):", err)
    );

    return NextResponse.json({ success: true, id });
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

// GET is intentionally not exported — form submissions are admin-only data.
// Retrieve them via the authenticated /api/admin/forms endpoint.

// ─── Validation ────────────────────────────────────────────────────────────────
// Only real inquiries get saved and emailed: every value is a short string, and
// there's a way to reach the person (a valid email or a phone number). Blank or
// junk posts from scanners are refused here instead of landing in the inbox.

const EMAIL_RE = /^[^\s@<>()]{1,64}@[^\s@<>()]{1,190}\.[a-z]{2,24}$/i;
const FORM_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const MAX_FIELDS = 30;
const MAX_VALUE = 5_000;

/** Fields a specific form must have filled in, beyond the contact rule. */
const REQUIRED_BY_FORM: Record<string, string[]> = {
  "host-event-inquiry": ["name", "email"],
  "competition-partner-inquiry": ["name", "email"],
};

type Checked = { formId: string; formName: string; data: Record<string, string> } | { error: string };

function checkSubmission(body: Record<string, unknown>): Checked {
  const formId = typeof body.formId === "string" ? body.formId.trim() : "";
  if (!FORM_ID_RE.test(formId)) return { error: "Invalid submission" };
  const formName = typeof body.formName === "string" ? body.formName.trim().slice(0, 120) : "";

  const raw = body.data;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { error: "Invalid submission" };
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0 || entries.length > MAX_FIELDS) return { error: "Invalid submission" };

  const data: Record<string, string> = {};
  for (const [key, value] of entries) {
    if (key.length > 64) return { error: "Invalid submission" };
    if (value === null || value === undefined) continue;
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
      return { error: "Invalid submission" };
    }
    const text = String(value).trim();
    if (text.length > MAX_VALUE) return { error: "Submission too large" };
    if (text) data[key] = text;
  }

  for (const key of REQUIRED_BY_FORM[formId] ?? []) {
    if (!data[key]) return { error: "Please fill in the required fields." };
  }
  if (data.email && !EMAIL_RE.test(data.email)) return { error: "Please enter a valid email address." };

  const values = Object.values(data);
  const reachable = values.some((v) => EMAIL_RE.test(v) || v.replace(/\D/g, "").length >= 7);
  if (!reachable) return { error: "Please include an email address or phone number so we can reply." };

  return { formId, formName, data };
}
