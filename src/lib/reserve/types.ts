/**
 * Shapes returned by the CG Bible's public reservations API
 * (cgbible.com/api/reservations-public — Bible instruction file 02, section 4).
 * Safe to import from client components: types only.
 */

export interface ReserveRules {
  min_minutes: number;
  max_minutes: number;
  step_minutes: number;
  /** How many days ahead guests can book online. */
  window_open_days: number;
  /** How many hours ahead of the start a booking must be made. */
  window_close_hours: number;
  min_age: number | null;
}

export interface SpaceSummary {
  room_id: number;
  table_id: number | null;
  name: string;
  min_guests: number;
  max_guests: number;
}

export interface BibleConfig {
  rules: ReserveRules;
  party: { min: number | null; max: number | null };
  policies: string[];
  spaces: SpaceSummary[];
}

export type CalendarStatus = "open" | "unavailable" | "event";

/** Why a date or time can't be booked (Bible build 01, section 7b). Only "full" has a waitlist. */
export type UnavailableReason = "full" | "closed" | "blackout" | "event" | "outside_window" | "party_size";

export interface CalendarDay {
  date: string; // YYYY-MM-DD
  status: CalendarStatus;
  event: { id: number; website_event_id: string | null; title: string } | null;
  /** Null when open. Absent on an older Bible. */
  reason?: UnavailableReason | null;
  /** True only when the day is booked up: offer the regular waitlist. */
  waitlist?: boolean;
}

export interface SlotStart {
  /** Minutes from the business day's midnight; may pass 1440 after midnight. */
  start_min: number;
  start_time: string; // HH:MM
  lengths: number[]; // minutes
  /** The service this start falls in (Bible file 06d); null/absent when none or on an older Bible. */
  service_id?: number | null;
}

/** One of the day's openings, e.g. Coffee 7:00 AM–12:00 PM (Bible file 06d). */
export interface ServiceInfo {
  id: number;
  label: string; // '' when staff haven't named it
  description: string; // '' when none
  open_time: string; // HH:MM
  close_time: string;
  open_min: number;
  close_min: number; // may exceed 1440 when it closes after midnight
}

export interface SpaceSlots extends SpaceSummary {
  room_name: string;
  starts: SlotStart[];
  /** Absent on an older Bible: render the flat list. */
  services?: ServiceInfo[];
}

export interface MaskedGuest {
  first_initial: string;
  email_hint: string;
  phone_hint: string;
}

export type LookupResult =
  | { match: false }
  | { match: true; masked: MaskedGuest; lookup_token: string; /** Already holds the most active reservations allowed (QA B2). */ at_limit?: boolean };

export interface NewGuest {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
}

export interface CreateRequestBody {
  date: string;
  start_time: string;
  start_min: number;
  minutes: number;
  party_size: number;
  room_id: number;
  table_id: number | null;
  event_id?: number | null;
  occasion_note: string;
  policy_ack: true;
  guest?: NewGuest;
  lookup_token?: string;
}

export type ReservationStatus =
  | "requested"
  | "approved"
  | "guest_confirmed"
  | "denied"
  | "cancelled"
  | "no_show"
  | "completed";

export interface GuestMessage {
  id: number;
  from: "guest" | "Common Good";
  kind: string | null; // 'late' for running-late notices
  body: string;
  created_at: string;
}

export interface ClosedReservation {
  closed: true;
  status: ReservationStatus;
  first_name: string;
  /** Who cancelled (cancelled only). Older Bible versions omit it. */
  cancelled_by?: "guest" | "staff" | null;
  /** The reason staff gave, for a staff cancellation or a denial; "" otherwise. */
  reason?: string;
  /** Paid events: what was paid and refunded stays visible after the booking closes. */
  payment?: GuestPayment | null;
  /** Paid events: the Bible's own event id (not the website's). */
  event_id?: number | null;
  date?: string;
  /** Paid events: true when the guest never finished paying and the hold ran out. */
  hold_expired?: boolean;
  /** Paid events: true when the guest let their unpaid hold go themselves ("Released. Nothing was charged."). */
  released_by_guest?: boolean;
  /** Paid events: the event, with its website id for "Start again". */
  event?: { id: number; title: string; website_event_id: string | null } | null;
}

export interface OpenReservation {
  closed: false;
  status: ReservationStatus;
  first_name: string;
  date: string;
  start_time: string;
  end_time: string;
  start_min: number;
  end_min: number;
  minutes: number;
  party_size: number;
  space: { room_id: number; table_id: number | null; name: string };
  party_range: { min: number; max: number };
  occasion_note: string;
  guest_notes: string;
  event_id: number | null;
  event: { id: number; title: string; website_event_id: string | null } | null;
  messages: GuestMessage[];
  change_request: { id: number; date: string; start_time: string; minutes: number; start_min: number } | null;
  /** The service the reservation starts in (Bible file 06d); null for events or outside every opening. */
  service?: { label: string; description: string } | null;
  can_confirm: boolean;
  policies: string[];
  /** Paid events (build 01): payment summary and refund previews. null (or absent on an older Bible) otherwise. */
  payment?: GuestPayment | null;
}

export type GuestReservation = ClosedReservation | OpenReservation;

export interface PartyChangeResult {
  ok: boolean;
  moved_to?: SpaceSummary;
  view?: GuestReservation;
}

/**
 * POST /api/reserve/r/:token/release-hold: the guest let their own unpaid hold go.
 * A refusal is an error with `code`: "paid" | "refunded" | "hold_expired" | "cancelled" |
 * "wrong_event" | "checkout_starting" | "payment_completed" | "not_paid_booking".
 */
export interface ReleaseHoldResult {
  ok: true;
  released: true;
  already_released: boolean;
  code: "released" | "already_released";
  message: string;
  view?: GuestReservation;
}

/** Error body from a failed call: the Bible's message plus any extras (e.g. party options). */
export interface ReserveErrorBody {
  error: string;
  options?: SpaceSummary[];
  /** Paid events: sold out / only N left / the table was just taken → offer the waitlist. */
  sold_out?: boolean;
  remaining?: number;
  waitlist?: boolean;
  taken?: boolean;
  /** Paid party change: the table would be lost, ask the guest first. */
  needs_confirmation?: boolean;
  preview?: ReduceOption;
  /** Releasing an unpaid hold: why it was refused (see ReleaseHoldResult). */
  code?: string;
}

/** Content the admin edits for the Reserve page (stored on this site, not the Bible). */
export interface ReserveFaq {
  id: string;
  question: string;
  answer: string;
}

export interface ReserveContent {
  title: string;
  intro: string;
  imageUrl?: string;
  imageAlt?: string;
  faq: ReserveFaq[];
}

/** What GET /api/reserve/config returns to the browser. */
export interface ReservePageConfig {
  bible: BibleConfig;
  content: ReserveContent;
  phone: string;
}

// ── Event reservations (Bible instruction file 06) ────────────────────────────

/** Where an event's reservation setup stands in the Bible. */
export type EventState = "pending" | "scheduled" | "open" | "closed";

export interface EventStatus {
  /** The Bible's own event id — what slots and requests take as `event_id`. */
  event_id: number;
  website_event_id: string;
  title: string;
  date: string;
  state: EventState;
  /** ISO 8601 with the bar's offset, e.g. 2026-12-01T00:00-06:00; null until confirmed. */
  opens_at: string | null;
  /** Paid event (tickets through Stripe). Absent on an older Bible. */
  paid?: boolean;
}

/** GET /events/:id — status, plus booking details when scheduled or open. */
export interface EventBooking extends EventStatus {
  start_time?: string | null;
  end_time?: string | null;
  rules?: Omit<ReserveRules, "window_open_days">;
  party?: { min: number | null; max: number | null };
  policies?: string[];
  spaces?: SpaceSummary[];
}

/** What the website admin sees per event. */
export interface EventReservationInfo {
  enabled: boolean;
  state: EventState | null;
  opens_at: string | null;
  /** Set up as a paid (ticketed) event in the CG Bible. */
  paid?: boolean;
}

// ── Paid events (build 01) ────────────────────────────────────────────────────
// All money is integer cents from the Bible. The website only formats it.

export interface PaidFee {
  cents: number;
  label: string;
  taxable: boolean;
  refundable: boolean;
}

export interface PaidPackage {
  id: number;
  name: string;
  tagline: string;
  includes: string[];
  price_cents: number;
}

export interface PaidTable {
  table_id: number;
  name: string;
  min_guests: number;
  max_guests: number;
  fixed_size: boolean;
  /** "This table is for parties of 4" / "For 2 to 4 guests" */
  size_label: string;
  fee: PaidFee | null;
}

export interface PaidSeating {
  id: number;
  name: string;
  note: string;
  /** The event date the seating starts on (a late seating that runs past midnight stays on it). */
  date: string;
  start_time: string;
  end_time: string;
  start_min: number;
  /** May pass 1440 (1470 = 12:30 AM the next morning). */
  end_min: number;
  starts_at: string;
  ends_at: string;
  times_label: string;
  packages: PaidPackage[];
  general_admission: {
    rooms: string[];
    remaining: number;
    sold_out: boolean;
    max_party: number;
    fee: PaidFee | null;
  } | null;
  /** Only tables that are free right now. */
  tables: PaidTable[];
  tables_offered: boolean;
  tables_sold_out: boolean;
  sold_out: boolean;
  /** False once the seating has started. */
  on_sale: boolean;
}

/** GET /events/:id for a paid event that is open or scheduled. */
export interface PaidEventBooking extends EventStatus {
  paid: true;
  test_mode: boolean;
  /** The event's "Allow test bookings" switch. Off on a test site: show the event, offer no booking. Absent on an older Bible. */
  test_bookings_allowed?: boolean;
  /** False: no Stripe key for this mode; don't offer checkout. */
  payments_ready: boolean;
  seatings: PaidSeating[];
  tax: { label: string; percent: string };
  cancellation_fee_cents: number;
  cancellation_fee_taxable: boolean;
  refund_cutoff: string | null;
  refund_cutoff_at: string | null;
  refund_cutoff_words: string;
  hold_minutes: number;
  policies: string[];
  min_age: number | null;
}

export type PaidKind = "ga" | "table";

export interface PriceLine {
  kind: "tickets" | "fee" | "tax" | string;
  label: string;
  quantity?: number;
  unit_cents?: number;
  cents: number;
}

/** POST /events/:id/quote */
export interface PaidQuote {
  tickets_cents: number;
  fee_cents: number;
  taxable_cents: number;
  tax_cents: number;
  total_cents: number;
  tax_percent: string;
  lines: PriceLine[];
  seating_id: number;
  package_id: number;
  kind: PaidKind;
  table_id: number | null;
  party_size: number;
  available: boolean;
  message: string;
}

/** What /api/reserve/paid-bookings hands the browser. */
export interface PaidBookingStart {
  /** Where to send the guest: Stripe's hosted checkout page. */
  checkout_url?: string | null;
  /** Instead of checkout: the guest's own page (a replay of a booking that is no longer waiting for payment). */
  reservation_url?: string | null;
  /** The guest's private reservation token (it is also in Stripe's return links). */
  token: string;
  hold_expires_at: string | null;
  test_mode: boolean;
}

export interface CancelPreview {
  refund_cents: number;
  refund_tax_cents?: number;
  kept_cents: number;
  kept_words?: string;
  before_cutoff: boolean;
  refund_cutoff?: string | null;
  /** Unpaid hold: nothing was charged. */
  pending?: boolean;
  /** The Bible's plain sentence: show it before the guest confirms. */
  message: string;
}

export interface ReduceOption {
  party_size: number;
  from: number;
  blocked: boolean;
  move_to_ga?: boolean;
  needs_confirmation?: boolean;
  refund_cents?: number;
  refund_tax_cents?: number;
  /** Blocked because general admission is full. */
  ga_full?: boolean;
  add_guests?: boolean;
  message: string;
}

export type PaymentStatus = "pending" | "paid" | "partially_refunded" | "refunded" | "expired";

/** `payment` on GET /r/:token for a paid booking. */
export interface GuestPayment {
  status: PaymentStatus;
  pending: boolean;
  /** While pending and the hold hasn't run out: lets the guest go back to pay. */
  checkout_url: string | null;
  hold_expires_at: string | null;
  test_mode: boolean;
  seating: { id: number; name: string; times_label: string };
  package: { name: string; tagline: string; includes: string[] };
  space: string;
  general_admission: boolean;
  lines: PriceLine[];
  tax_cents: number;
  total_paid_cents: number;
  refunded_cents: number;
  refunds: { amount_cents: number; status: string; created_at: string }[];
  refund_cutoff: string | null;
  refund_cutoff_at: string | null;
  refund_cutoff_words: string;
  before_cutoff: boolean;
  can_cancel: boolean;
  cancel_preview: CancelPreview | null;
  can_reduce: boolean;
  reduce_options?: ReduceOption[];
  add_guests_message: string;
  /** The event's website id (link "Start again" to it). Absent on an older Bible. */
  website_event_id?: string | null;
}

// ── Waitlist (build 01, section 7.5) ──────────────────────────────────────────

export type WaitlistWant = "ga" | "table" | "either";

export type WaitlistStatus = "waiting" | "offered" | "accepted" | "expired" | "left" | "removed";

export interface WaitlistView {
  kind: "event" | "regular";
  status: WaitlistStatus;
  party_size: number;
  date: string;
  /** Plain words: "Saturday, December 12, starting between 6:00 PM and 8:00 PM, party of 4" */
  what: string;
  want: WaitlistWant | null;
  event: { id: number; title: string; website_event_id: string | null } | null;
  seating_id: number | null;
  time_from: string | null;
  time_to: string | null;
  offer: {
    date: string;
    start_time: string;
    end_time: string;
    start_min: number;
    end_min: number;
    space: string;
    expires_at: string;
  } | null;
  can_leave: boolean;
  can_accept: boolean;
  test_mode: boolean;
}

export interface WaitlistJoinResult {
  ok: true;
  status: WaitlistStatus | "already_on_waitlist";
  /** True when the guest was already on this list (one entry per seating or date): status "already_on_waitlist". */
  replayed: boolean;
  /** The Bible's sentence for a repeat ("You are already on the waitlist. Check your email for the link."). */
  message?: string;
  /** The entry was made from a test copy of the site. */
  test_mode: boolean;
}
