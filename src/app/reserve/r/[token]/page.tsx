import type { Metadata } from "next";
import PageThemeWrapper from "@/components/layout/PageThemeWrapper";
import { resolveTheme } from "@/lib/themes";
import type { ThemeName } from "@/lib/themes";
import { getPageHeader } from "@/lib/pageheaders";
import { getSiteSettings } from "@/lib/siteconfig";
import { reserveEnabled } from "@/lib/reserve/enabled";
import { getReserveContent } from "@/lib/reserve/content";
import { getConfig, getReservation, getEventStatuses, BibleError, UNAVAILABLE_MESSAGE } from "@/lib/reserve/bible";
import { getEventsData } from "@/lib/eventsdata";
import { isToken } from "@/lib/reserve/format";
import type { GuestReservation } from "@/lib/reserve/types";
import GuestPageClient from "./GuestPageClient";

export const dynamic = "force-dynamic";

// A private page: never indexed, and the token must not leak through Referer.
export const metadata: Metadata = {
  title: "Your reservation",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const NOT_FOUND = "We couldn't find that reservation. Check the link in your email, or call us.";

/**
 * Where "Start again" sends a guest whose paid booking wasn't finished: the
 * event's booking sheet, from the website event id the Bible sends. Only an
 * older Bible without it needs the match against the website's upcoming events.
 * Falls back to the Events page.
 */
async function eventHrefFor(r: GuestReservation | null): Promise<string> {
  if (!r || !r.payment) return "/events";
  // The Bible names the event's website id on paid bookings (payment.website_event_id, and event on closed ones).
  const wid = r.payment.website_event_id || r.event?.website_event_id;
  if (wid) return `/events?event=${encodeURIComponent(wid)}`;
  // Fallback for an older Bible without those fields.
  // Only an unfinished (hold ran out) booking offers "Start again"; skip the lookup otherwise.
  const bibleId = r.closed && r.hold_expired ? r.event_id : null;
  if (!bibleId) return "/events";
  try {
    const { events } = await getEventsData();
    const statuses = await getEventStatuses(events.filter((e) => !e.seriesId && e.recurrence !== "weekly").map((e) => e.id));
    const hit = Object.values(statuses).find((st) => st.event_id === bibleId);
    return hit ? `/events?event=${encodeURIComponent(hit.website_event_id)}` : "/events";
  } catch {
    return "/events";
  }
}

export default async function GuestReservationPage({
  params,
  searchParams,
}: {
  params: { token: string };
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  // A guest's own link always works, even while new bookings are switched off.
  const [header, content, settings, bookingOpen] = await Promise.all([
    getPageHeader("reserve"),
    getReserveContent(),
    getSiteSettings(),
    reserveEnabled(),
  ]);
  const themeName: ThemeName = header.theme ?? "green";
  const theme = resolveTheme(header);

  let reservation: GuestReservation | null = null;
  let problem = "";
  if (!isToken(params.token)) {
    problem = NOT_FOUND;
  } else {
    try {
      reservation = await getReservation(params.token);
    } catch (e) {
      problem = e instanceof BibleError && e.status === 404 ? NOT_FOUND : e instanceof BibleError ? e.message : UNAVAILABLE_MESSAGE;
    }
  }

  // The overall party range (smallest minimum to largest maximum across bookable
  // spaces) bounds the party-size stepper, as on the Reserve page.
  const partyRange =
    reservation && !reservation.closed
      ? await getConfig()
          .then((c) => ({ min: c.party.min ?? 0, max: c.party.max ?? 0 }))
          .catch(() => ({ min: 0, max: 0 }))
      : { min: 0, max: 0 };

  // Back from Stripe's checkout page. Only tells the page what to say while it checks: never proof of payment.
  const rawCheckout = searchParams?.checkout;
  const checkout = rawCheckout === "success" || rawCheckout === "cancelled" ? rawCheckout : null;
  const eventHref = await eventHrefFor(reservation);

  return (
    <PageThemeWrapper
      fixedTheme={themeName}
      customBg={header.customBg}
      customText={header.customText}
      customMuted={header.customMuted}
      showIllustration={false}
      bgImageUrl={header.bgImageUrl}
    >
      <GuestPageClient
        token={reservation ? params.token : ""}
        initial={reservation}
        problem={problem}
        faq={content.faq}
        phone={settings.phone}
        partyRange={partyRange}
        bookingOpen={bookingOpen}
        theme={{ bg: theme.bg, text: theme.text, muted: theme.muted }}
        checkout={checkout}
        eventHref={eventHref}
      />
    </PageThemeWrapper>
  );
}
