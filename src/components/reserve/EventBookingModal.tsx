"use client";

import { useCallback, useEffect, useState } from "react";
import type { EventBooking, PaidEventBooking } from "@/lib/reserve/types";
import { dateLong, opensAtLabel, telHref } from "@/lib/reserve/format";
import BookingFlow from "./BookingFlow";
import PaidBookingFlow from "./PaidBookingFlow";
import { api, ApiError, GENERIC_ERROR, Loading, Modal, RvRoot, SkeletonRow, type RvTheme } from "./ui";

/** A paid event (tickets through Stripe) carries seatings instead of one time window. */
function isPaid(b: EventBooking | PaidEventBooking | null): b is PaidEventBooking {
  return !!b && (b as PaidEventBooking).paid === true && Array.isArray((b as PaidEventBooking).seatings);
}

/**
 * Booking for one event, opened from the Events page: a full-screen sheet on
 * phones. Loads the event's own party range, tables and policies from the Bible.
 * A paid event shows its seatings and tickets instead (PaidBookingFlow).
 */
export default function EventBookingModal({
  websiteEventId,
  title,
  open,
  onClose,
  phone,
  theme,
}: {
  websiteEventId: string;
  title: string;
  open: boolean;
  onClose: () => void;
  phone: string;
  theme: RvTheme;
}) {
  const [booking, setBooking] = useState<EventBooking | PaidEventBooking | null>(null);
  const [error, setError] = useState("");
  // Bumped to load the event again (a paid event's tables and tickets change as guests book).
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((n) => n + 1), []);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    if (reloadKey === 0) setBooking(null);
    setError("");
    api<EventBooking | PaidEventBooking>(`/api/reserve/events/${encodeURIComponent(websiteEventId)}`, { signal: ctrl.signal })
      .then(setBooking)
      .catch((e) => {
        if ((e as Error).name === "AbortError") return;
        // A failed refresh keeps what the guest is looking at; only the first load shows the error.
        if (reloadKey === 0) setError(e instanceof ApiError ? e.message : GENERIC_ERROR);
      });
    return () => ctrl.abort();
  }, [open, websiteEventId, reloadKey]);

  const name = booking?.title || title;
  const paid = isPaid(booking);
  const ready =
    !paid && booking?.state === "open" && booking.party?.min != null && booking.party?.max != null && booking.date;

  return (
    <RvRoot theme={theme}>
      <Modal
        open={open}
        onClose={onClose}
        size="full"
        title={
          <>
            {paid || booking?.paid ? `Get tickets for ${name}` : `Reserve a table for ${name}`}
            {booking?.date && (
              <span className="block text-sm mt-1 opacity-75" style={{ fontFamily: "var(--font-body, inherit)", letterSpacing: 0 }}>
                {dateLong(booking.date)}
              </span>
            )}
          </>
        }
      >
        <div className="pt-2 pb-6">
          {error ? (
            <p role="alert">
              {error}{" "}
              <a className="rv-link" href={telHref(phone)}>
                {phone}
              </a>
            </p>
          ) : !booking ? (
            <>
              <Loading label="Loading the event" />
              <SkeletonRow count={3} w={120} />
              <div className="mt-6">
                <SkeletonRow count={6} />
              </div>
            </>
          ) : paid && booking.state === "open" ? (
            <PaidBookingFlow booking={booking} websiteEventId={websiteEventId} phone={phone} reload={reload} />
          ) : ready ? (
            <BookingFlow
              party={{ min: booking.party!.min!, max: booking.party!.max! }}
              policies={booking.policies ?? []}
              phone={phone}
              defaultParty={2}
              event={{ websiteId: websiteEventId, eventId: booking.event_id, title: name, date: booking.date }}
            />
          ) : booking.state === "scheduled" && booking.opens_at ? (
            <p>
              {booking.paid ? "Tickets go on sale" : "Reservations open"} {opensAtLabel(booking.opens_at)}.
            </p>
          ) : booking.state === "pending" ? (
            <p>{booking.paid ? "Check back soon for tickets." : "Check back soon to reserve a table."}</p>
          ) : (
            <p>
              {booking.paid ? "Ticket sales for this event are closed." : "Reservations for this event are closed."} Questions? Call us at{" "}
              <a className="rv-link" href={telHref(phone)}>
                {phone}
              </a>
              .
            </p>
          )}
        </div>
      </Modal>
    </RvRoot>
  );
}
