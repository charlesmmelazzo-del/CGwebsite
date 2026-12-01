import { redirect } from "next/navigation";

/**
 * /events/<website_event_id> — the link in the Bible's "a spot opened" waitlist
 * emails (build 01, section 7.5). The Events page already opens an event from
 * /events?event=<id>: it scrolls to the card and opens its booking sheet when
 * the event is taking bookings.
 */
export const dynamic = "force-dynamic";

export default function EventLink({ params }: { params: { id: string } }) {
  let id = params.id;
  // Next may hand the segment over still percent-encoded; ids never contain "%" themselves.
  if (/%[0-9A-Fa-f]{2}/.test(id)) {
    try {
      id = decodeURIComponent(id);
    } catch {
      /* keep it as it came */
    }
  }
  redirect(`/events?event=${encodeURIComponent(id)}`);
}
