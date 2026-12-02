// npm run test:reserve — the website → Bible client: timeouts, one retry,
// failure logging, the request Idempotency-Key, and rate-limit refunds (QA A2).
// A preload stubs "server-only" so it imports in plain Node.

import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  bible, BibleError, classifyFailure, mayRetry, createRequest, getSlots, idempotencyKeyFor,
  createPaidBooking, getPaidQuote, lookupGuest, getWaitlist, setPaidRetryDelayForTests, releaseHold, type CreatePaidBookingBody,
} from "../bible";
import { money, seatingTimes, timesLabelWords, isWaitlistToken, isToken } from "../format";
import { fromError } from "../route";
import { isRateLimited, LIMITS } from "@/lib/rateLimit";
import type { CreateRequestBody } from "../types";

process.env.RESERVATIONS_SYNC_KEY = "test-key-0123456789abcdefghij";
process.env.BIBLE_API_URL = "https://bible.test";

let checks = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  checks++;
  console.log(`  ✓ ${name}`);
}

type Call = { url: string; init: RequestInit };
const realFetch = globalThis.fetch;
const logs: string[] = [];
console.error = (...a: unknown[]) => logs.push(a.join(" "));
console.warn = (...a: unknown[]) => logs.push(a.join(" "));

/** Replace fetch with a script: each entry answers one call (an Error rejects). */
function script(steps: (Error | { status: number; body: unknown })[]): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const step = steps.shift();
    if (!step) throw new Error("unexpected extra fetch");
    if (step instanceof Error) throw step;
    return new Response(JSON.stringify(step.body), { status: step.status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return calls;
}
const fetchFailed = (code: string) => Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error(code), { code }) });
const timeout = () => Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });

const body: CreateRequestBody = {
  date: "2026-11-25", start_time: "18:00", start_min: 1080, minutes: 120, party_size: 8, room_id: 1, table_id: null,
  occasion_note: "", policy_ack: true, guest: { first_name: "A", last_name: "B", email: "a@b.co", phone: "6305551234" },
};

(async () => {
  console.log("failure classification");
  await test("connect refusals and connect timeouts are 'connect'", () => {
    assert.equal(classifyFailure(fetchFailed("ECONNREFUSED")).kind, "connect");
    assert.equal(classifyFailure(fetchFailed("UND_ERR_CONNECT_TIMEOUT")).kind, "connect");
    assert.equal(classifyFailure(fetchFailed("EAI_AGAIN")).kind, "connect");
  });
  await test("our own per-attempt timeout and header timeouts are 'timeout'", () => {
    assert.equal(classifyFailure(timeout()).kind, "timeout");
    assert.equal(classifyFailure(fetchFailed("UND_ERR_HEADERS_TIMEOUT")).kind, "timeout");
  });
  await test("a reset mid-request is 'network'", () => {
    assert.equal(classifyFailure(fetchFailed("ECONNRESET")).kind, "network");
  });
  await test("retry rules: GETs retry on anything, plain writes only when nothing was sent, keyed writes on anything", () => {
    assert.equal(mayRetry("GET", "timeout", false), true);
    assert.equal(mayRetry("POST", "connect", false), true);
    assert.equal(mayRetry("POST", "timeout", false), false);
    assert.equal(mayRetry("POST", "network", false), false);
    assert.equal(mayRetry("POST", "timeout", true), true);
  });

  console.log("bible()");
  await test("a GET that times out once is retried and succeeds", async () => {
    logs.length = 0;
    const calls = script([timeout(), { status: 200, body: [{ room_id: 1 }] }]);
    const out = await getSlots("2026-11-25", 8);
    assert.equal(calls.length, 2);
    assert.deepEqual(out, [{ room_id: 1 }]);
    assert.match(logs[0], /\[reserve\] Bible GET \/slots failed: phase=timeout error=TimeoutError .*elapsed=\d+ms .*attempt=1 → retrying/);
  });
  await test("a GET failing twice gives up with 503, marked as never answered, and logs both attempts", async () => {
    logs.length = 0;
    const calls = script([fetchFailed("ECONNREFUSED"), fetchFailed("ECONNREFUSED")]);
    await assert.rejects(getSlots("2026-11-25", 8), (e: unknown) => e instanceof BibleError && e.status === 503 && e.reached === false);
    assert.equal(calls.length, 2);
    assert.equal(logs.filter((l) => l.includes("phase=connect error=TypeError/ECONNREFUSED")).length, 2);
  });
  await test("a plain write that times out is NOT retried (it may have arrived)", async () => {
    const calls = script([timeout()]);
    await assert.rejects(bible("POST", "/r/x/messages", { body: "hi" }), (e: unknown) => e instanceof BibleError && !e.reached);
    assert.equal(calls.length, 1);
  });
  await test("a plain write that never connected IS retried", async () => {
    const calls = script([fetchFailed("ECONNREFUSED"), { status: 201, body: { ok: true } }]);
    await bible("POST", "/r/x/messages", { body: "hi" });
    assert.equal(calls.length, 2);
  });
  await test("POST /requests sends an Idempotency-Key and retries a timeout with the same key", async () => {
    const calls = script([timeout(), { status: 200, body: { token: "t", status: "requested", replayed: true } }]);
    const out = await createRequest(body, "key-abcdefghijklmnop");
    assert.equal(out.token, "t");
    assert.equal(calls.length, 2);
    const keys = calls.map((c) => (c.init.headers as Record<string, string>)["Idempotency-Key"]);
    assert.deepEqual(keys, ["key-abcdefghijklmnop", "key-abcdefghijklmnop"]);
  });
  await test("a Bible error answer is not retried and keeps its message", async () => {
    const calls = script([{ status: 409, body: { error: "Sorry, that time is no longer available." } }]);
    await assert.rejects(createRequest(body, "key-abcdefghijklmnop"), (e: unknown) => e instanceof BibleError && e.status === 409 && e.reached);
    assert.equal(calls.length, 1);
  });

  console.log("idempotency key");
  await test("same submission + same request → same key; a changed request → a new key", () => {
    const a = idempotencyKeyFor("sub-12345678", body);
    assert.equal(a, idempotencyKeyFor("sub-12345678", body));
    assert.notEqual(a, idempotencyKeyFor("sub-12345678", { ...body, start_time: "19:00", start_min: 1140 }));
    assert.notEqual(a, idempotencyKeyFor("sub-87654321", body));
    assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  });
  await test("a missing or junk submission id still gets a usable, unique key", () => {
    const a = idempotencyKeyFor("", body);
    assert.match(a, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(a, idempotencyKeyFor("", body));
  });

  console.log("rate limit refund");
  await test("an attempt that never reached the Bible doesn't use up a guest's request", () => {
    const req = new NextRequest("https://site.test/api/reserve/request", { headers: { "x-forwarded-for": "203.0.113.9" } });
    const ip = "203.0.113.9";
    for (let i = 0; i < LIMITS.request.max - 1; i++) assert.equal(isRateLimited("request", ip), false);
    // The last allowed try fails without an answer from the Bible...
    assert.equal(isRateLimited("request", ip), false);
    fromError(new BibleError(503, "x", {}, false), { req, bucket: "request" });
    // ...so the guest can still try once more.
    assert.equal(isRateLimited("request", ip), false);
    assert.equal(isRateLimited("request", ip), true);
  });
  await test("a real answer from the Bible still counts", () => {
    const req = new NextRequest("https://site.test/api/reserve/request", { headers: { "x-forwarded-for": "203.0.113.10" } });
    const ip = "203.0.113.10";
    for (let i = 0; i < LIMITS.request.max; i++) isRateLimited("request", ip);
    fromError(new BibleError(409, "taken"), { req, bucket: "request" });
    assert.equal(isRateLimited("request", ip), true);
  });

  console.log("paid events (build 01)");
  const paid: CreatePaidBookingBody = {
    website_event_id: "nye-2026", seating_id: 31, package_id: 44, kind: "table", table_id: 7, party_size: 4, policy_ack: true,
    guest: { first_name: "A", last_name: "B", email: "a@b.co", phone: "6305551234" },
  };
  setPaidRetryDelayForTests(1);
  const ok = { token: "t", status: "pending_payment", checkout_url: "https://checkout.stripe.com/c/pay/cs_test", hold_expires_at: null, total_cents: 57750, test_mode: true };
  await test("a paid booking that times out is retried once with the SAME key (the Bible keeps the key with the hold)", async () => {
    const calls = script([timeout(), { status: 200, body: { ...ok, replayed: true } }]);
    const out = await createPaidBooking(paid, "key-abcdefghijklmnop");
    assert.equal(calls.length, 2);
    assert.equal(out.replayed, true);
    assert.deepEqual(calls.map((c) => (c.init.headers as Record<string, string>)["Idempotency-Key"]), ["key-abcdefghijklmnop", "key-abcdefghijklmnop"]);
  });
  await test("a 502 from Stripe is retried once with the same key and resumes the same reservation", async () => {
    const calls = script([{ status: 502, body: { error: "We couldn't start the payment. Please try again in a minute." } }, { status: 200, body: { ...ok, replayed: true } }]);
    const out = await createPaidBooking(paid, "key-abcdefghijklmnop");
    assert.equal(calls.length, 2);
    assert.equal(out.checkout_url, ok.checkout_url);
    assert.equal((calls[1].init.headers as Record<string, string>)["Idempotency-Key"], "key-abcdefghijklmnop");
  });
  await test("two 502s in a row give the guest the Bible's sentence", async () => {
    script([{ status: 502, body: { error: "We couldn't start the payment. Please try again in a minute." } }, { status: 502, body: { error: "We couldn't start the payment. Please try again in a minute." } }]);
    await assert.rejects(createPaidBooking(paid, "key-abcdefghijklmnop"), (e: unknown) => e instanceof BibleError && e.status === 502 && /couldn't start the payment/.test(e.message));
  });
  await test("a 409 (e.g. pending hold) is not retried", async () => {
    const calls = script([{ status: 409, body: { error: "You have a booking for X waiting for payment.", pending_hold: true } }]);
    await assert.rejects(createPaidBooking(paid, "key-abcdefghijklmnop"), (e: unknown) => e instanceof BibleError && e.status === 409 && e.extra.pending_hold === true);
    assert.equal(calls.length, 1);
  });
  await test("pending_hold (with its checkout_url) and already_booked pass through; a reservation token never does", async () => {
    const out = await fromError(
      new BibleError(409, "m", { pending_hold: true, checkout_url: "https://checkout.stripe.com/c/pay/cs_x", hold_expires_at: "2026-12-01T20:31:00.000Z", resume_token: "tok", token: "t2", internal: 1 }),
    ).json();
    assert.deepEqual(out, { error: "m", pending_hold: true, checkout_url: "https://checkout.stripe.com/c/pay/cs_x", hold_expires_at: "2026-12-01T20:31:00.000Z" });
    const b2 = await fromError(new BibleError(409, "m2", { already_booked: true })).json();
    assert.equal(b2.already_booked, true);
  });
  await test("test bookings turned off (403) passes its flag", async () => {
    const res = fromError(new BibleError(403, "Test bookings are turned off for this event.", { test_bookings_allowed: false }));
    assert.equal(res.status, 403);
    assert.deepEqual(await res.json(), { error: "Test bookings are turned off for this event.", test_bookings_allowed: false });
  });
  await test("a refused regular waitlist entry passes its reason and waitlist: false", async () => {
    const out = await fromError(new BibleError(409, "That time is set aside for an event. There is no waitlist for it.", { reason: "event", waitlist: false })).json();
    assert.deepEqual(out, { error: "That time is set aside for an event. There is no waitlist for it.", waitlist: false, reason: "event" });
  });
  await test("a paid booking that never connected IS retried with the same key", async () => {
    const calls = script([fetchFailed("ECONNREFUSED"), { status: 201, body: { token: "t", status: "pending_payment", checkout_url: "https://checkout.stripe.com/c/pay/cs_test", hold_expires_at: null, total_cents: 57750, test_mode: true } }]);
    const out = await createPaidBooking(paid, "key-abcdefghijklmnop");
    assert.equal(calls.length, 2);
    assert.equal(out.checkout_url, "https://checkout.stripe.com/c/pay/cs_test");
  });
  await test("the body carries the choice and no amount", async () => {
    const calls = script([{ status: 201, body: { token: "t", status: "pending_payment" } }]);
    await createPaidBooking(paid, "key-abcdefghijklmnop");
    const sent = JSON.parse(String(calls[0].init.body));
    assert.equal(sent.seating_id, 31);
    assert.equal(sent.policy_ack, true);
    assert.ok(!Object.keys(sent).some((k) => /cents|amount|price|total/i.test(k)));
  });
  await test("the Bible's own 503 sentence (no Stripe key) reaches the guest for paid bookings", async () => {
    script([{ status: 503, body: { error: "Online payment is not set up yet. Please call the bar to book." } }]);
    await assert.rejects(createPaidBooking(paid, "key-abcdefghijklmnop"), (e: unknown) => e instanceof BibleError && e.status === 503 && /not set up yet/.test(e.message));
  });
  await test("other calls still hide a 5xx behind the usual message", async () => {
    script([{ status: 503, body: { error: "internal detail" } }]);
    await assert.rejects(getPaidQuote("nye-2026", { seating_id: 31, kind: "ga", party_size: 2 }), (e: unknown) => e instanceof BibleError && !/internal/.test(e.message));
  });
  await test("sold-out and waitlist flags pass through to the browser; nothing else does", async () => {
    const res = fromError(new BibleError(409, "Sorry, general admission for X is sold out.", { sold_out: true, remaining: 0, waitlist: true, secret: "x" }));
    const out = await res.json();
    assert.equal(res.status, 409);
    assert.deepEqual(out, { error: "Sorry, general admission for X is sold out.", sold_out: true, remaining: 0, waitlist: true });
  });
  await test("the smaller-party preview passes through with needs_confirmation", async () => {
    const preview = { party_size: 3, from: 4, blocked: false, move_to_ga: true, needs_confirmation: true, refund_cents: 12650, message: "m" };
    const out = await fromError(new BibleError(409, "m", { needs_confirmation: true, preview })).json();
    assert.equal(out.needs_confirmation, true);
    assert.deepEqual(out.preview, preview);
  });
  await test("releasing an unpaid hold: POST /r/<token>/release-hold with the event and seating, never retried after it was sent", async () => {
    const tok = "a".repeat(43);
    let calls = script([{ status: 200, body: { ok: true, released: true, already_released: false, code: "released", message: "Released. Nothing was charged." } }]);
    const out = await releaseHold(tok, { website_event_id: "NYE", seating_id: 31 });
    assert.equal(out.released, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].init.method, "POST");
    assert.ok(calls[0].url.endsWith(`/api/reservations-public/r/${tok}/release-hold`));
    const sent = JSON.parse(String(calls[0].init.body));
    assert.equal(sent.website_event_id, "NYE");
    assert.equal(sent.seating_id, 31);
    calls = script([timeout()]);
    await assert.rejects(releaseHold(tok), (e: unknown) => e instanceof BibleError && e.status === 503);
    assert.equal(calls.length, 1);
  });
  await test("a refused release passes its code (and nothing else) to the browser", async () => {
    const out = await fromError(new BibleError(409, "This booking is paid…", { code: "paid", secret: "x" })).json();
    assert.equal(out.code, "paid");
    assert.equal(out.secret, undefined);
  });
  await test("lookup sends seating_id only when given", async () => {
    const calls = script([{ status: 200, body: { match: false } }, { status: 200, body: { match: false } }]);
    await lookupGuest({ email: "a@b.co" });
    await lookupGuest({ email: "a@b.co" }, 31);
    assert.equal(JSON.parse(String(calls[0].init.body)).seating_id, undefined);
    assert.equal(JSON.parse(String(calls[1].init.body)).seating_id, 31);
  });
  await test("waitlist tokens are kept out of the log", async () => {
    logs.length = 0;
    script([fetchFailed("ECONNREFUSED"), fetchFailed("ECONNREFUSED")]);
    await assert.rejects(getWaitlist("abcdefghijklmnopqrstuvwxyz012345"));
    assert.ok(logs.length > 0 && logs.every((l) => !l.includes("abcdefghijklmnopqrstuvwxyz012345") && l.includes("/waitlist/…")));
  });
  await test("money formats integer cents and never does arithmetic on prices", () => {
    assert.equal(money(57225), "$572.25");
    assert.equal(money(2500), "$25.00");
    assert.equal(money(2500, { short: true }), "$25");
    assert.equal(money(12650, { short: true }), "$126.50");
    assert.equal(money(123456789), "$1,234,567.89");
    assert.equal(money(0), "$0.00");
    assert.equal(money(-500), "-$5.00");
  });
  await test("a seating past midnight reads '9:00 PM to 12:30 AM'", () => {
    assert.equal(seatingTimes(1260, 1470), "9:00 PM to 12:30 AM");
    assert.equal(seatingTimes(1020, 1230), "5:00 PM to 8:30 PM");
    assert.equal(timesLabelWords("9:00 PM – 12:30 AM"), "9:00 PM to 12:30 AM");
  });
  await test("waitlist tokens (32 chars) are accepted; reservation tokens stay 43", () => {
    assert.equal(isWaitlistToken("abcdefghijklmnopqrstuvwxyz012345"), true);
    assert.equal(isWaitlistToken("short"), false);
    assert.equal(isWaitlistToken("../../etc/passwd-aaaaaaaaaaaaaaaa"), false);
    assert.equal(isToken("abcdefghijklmnopqrstuvwxyz012345"), false);
  });

  globalThis.fetch = realFetch;
  console.log(`\n${checks} passed`);
})().catch((e) => {
  globalThis.fetch = realFetch;
  process.stdout.write(`FAILED: ${e?.stack || e}\n`);
  process.exit(1);
});
