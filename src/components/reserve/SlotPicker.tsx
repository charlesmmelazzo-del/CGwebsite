"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { CalendarDay, EventStatus, ServiceInfo, SlotStart, SpaceSlots } from "@/lib/reserve/types";
import { dayOfMonth, lengthLabel, monthShort, telHref, time12, weekdayIndex, dateLong, serviceHeading } from "@/lib/reserve/format";
import { api, ApiError, Choice, ErrorNote, Loading, Modal, ServiceInfoButton, SkeletonRow } from "./ui";

export interface Selection {
  date: string;
  space: SpaceSlots;
  start: SlotStart;
  minutes: number;
  /** The service the chosen start falls in, when the Bible sent services. */
  service: ServiceInfo | null;
}

interface StartGroup {
  key: string;
  service: ServiceInfo | null;
  starts: SlotStart[];
}

/**
 * Start times grouped by service, in time order. Returns null when the flat list
 * should be shown: no services (older Bible), or one service with no name and no description.
 */
function groupStarts(space: SpaceSlots): { groups: StartGroup[]; multiple: boolean } | null {
  const services = [...(space.services ?? [])].sort((a, b) => a.open_min - b.open_min);
  if (!services.length) return null;
  if (services.length === 1 && !services[0].label.trim() && !services[0].description.trim()) return null;
  const groups: StartGroup[] = services
    .map((sv) => ({ key: `sv-${sv.id}`, service: sv, starts: space.starts.filter((st) => st.service_id === sv.id) }))
    .filter((g) => g.starts.length > 0);
  // Starts that match no listed service go last, without a heading.
  const known = new Set(services.map((sv) => sv.id));
  const rest = space.starts.filter((st) => st.service_id == null || !known.has(st.service_id));
  if (rest.length) groups.push({ key: "sv-none", service: null, starts: rest });
  return { groups, multiple: services.length >= 2 };
}

const spaceKey = (s: { room_id: number; table_id: number | null }) => `${s.room_id}:${s.table_id ?? ""}`;
const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const PRIVATE_EVENT_HREF = "/events?tab=host#inquiry";

/**
 * Date → where → start time → length, driven entirely by what the Bible returns.
 * Used by the Reserve page (new bookings) and the guest page (time changes).
 */
export default function SlotPicker({
  party,
  mode,
  calendarUrl,
  slotsUrl,
  onChange,
  refreshKey = 0,
  phone,
  belowCalendar,
  stepNumbers = [2, 3],
  fixedDate,
  spaceLabel = (s) => `${s.name} · ${s.min_guests}–${s.max_guests}`,
  noSlots,
  currentDate,
  onWaitlist,
}: {
  party: number;
  mode: "new" | "change";
  /** Not needed with fixedDate. */
  calendarUrl?: string;
  slotsUrl: (date: string) => string;
  onChange: (s: Selection | null) => void;
  /** Bump to re-fetch the open day's slots (e.g. after a slot was taken). */
  refreshKey?: number;
  phone: string;
  belowCalendar?: ReactNode;
  stepNumbers?: [number, number];
  /** Skip the date step: the booking is for this date (an event). */
  fixedDate?: string;
  spaceLabel?: (s: SpaceSlots) => string;
  /** Replaces the "Nothing is open…" sentence. */
  noSlots?: ReactNode;
  /** Change mode: the reservation's own date, always selectable (its own booking is what fills it). */
  currentDate?: string;
  /** Reserve page: offer "Join the waitlist" where a date or time is unavailable (build 01, section 7.5). */
  onWaitlist?: (date: string) => void;
}) {
  /** A date the guest can't pick. New bookings open a pop-up instead; time changes just can't choose it. */
  const blocked = (d: CalendarDay) => d.status !== "open" && !(mode === "change" && d.date === currentDate);
  const [days, setDays] = useState<CalendarDay[] | null>(null);
  const [calError, setCalError] = useState("");
  const [date, setDate] = useState<string | null>(fixedDate ?? null);
  // The event pop-up asks the Bible where that event's setup stands.
  const [popupState, setPopupState] = useState<EventStatus["state"] | null>(null);
  const [slots, setSlots] = useState<SpaceSlots[] | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState("");
  const [space, setSpace] = useState<string | null>(null);
  const [startMin, setStartMin] = useState<number | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [popup, setPopup] = useState<CalendarDay | null>(null);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // ── Calendar (re-fetched when the party size changes) ──
  useEffect(() => {
    if (fixedDate || !calendarUrl) return;
    const ctrl = new AbortController();
    setCalError("");
    setDays(null);
    api<CalendarDay[]>(calendarUrl, { signal: ctrl.signal })
      .then((d) => {
        const list = Array.isArray(d) ? d : [];
        setDays(list);
        // Drop the chosen date if it is no longer bookable for this party.
        setDate((cur) => {
          if (!cur) return cur;
          const hit = list.find((x) => x.date === cur);
          if (!hit) return null;
          if (blocked(hit)) return null;
          return cur;
        });
      })
      .catch((e) => {
        if ((e as Error).name === "AbortError") return;
        setCalError(e instanceof ApiError ? e.message : "We couldn't load the calendar.");
        setDays([]);
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- blocked() only reads mode and currentDate
  }, [calendarUrl, mode, fixedDate, currentDate]);

  useEffect(() => {
    if (fixedDate) setDate(fixedDate);
  }, [fixedDate]);

  // ── Slots for the chosen date ──
  const slotsFor = date ? slotsUrl(date) : null;
  useEffect(() => {
    if (!slotsFor) {
      setSlots(null);
      return;
    }
    const ctrl = new AbortController();
    setSlotsLoading(true);
    setSlotsError("");
    api<SpaceSlots[]>(slotsFor, { signal: ctrl.signal })
      .then((d) => {
        const list = (Array.isArray(d) ? d : []).filter((s) => s.starts?.length);
        setSlots(list);
        // Keep earlier picks only while they are still offered.
        setSpace((cur) => {
          if (list.length === 1) return spaceKey(list[0]);
          return cur && list.some((s) => spaceKey(s) === cur) ? cur : null;
        });
      })
      .catch((e) => {
        if ((e as Error).name === "AbortError") return;
        setSlots([]);
        setSlotsError(e instanceof ApiError ? e.message : "We couldn't load times for that day.");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setSlotsLoading(false);
      });
    return () => ctrl.abort();
  }, [slotsFor, refreshKey]);

  // Reserve page: a picked day with nothing open offers the waitlist only when the Bible says it's booked up.
  const [dayWaitlist, setDayWaitlist] = useState<string | null>(null);
  const hasWaitlist = !!onWaitlist;
  useEffect(() => {
    setDayWaitlist(null);
    if (!hasWaitlist || !date || slotsLoading || !slots || slots.length > 0 || slotsError) return;
    const ctrl = new AbortController();
    api<{ waitlist: boolean }>(`/api/reserve/availability?date=${date}&party=${party}`, { signal: ctrl.signal })
      .then((a) => setDayWaitlist(a.waitlist === true ? date : null))
      .catch(() => {});
    return () => ctrl.abort();
  }, [hasWaitlist, date, party, slots, slotsLoading, slotsError]);

  const chosenSpace = useMemo(() => slots?.find((s) => spaceKey(s) === space) ?? null, [slots, space]);
  const chosenStart = useMemo(() => chosenSpace?.starts.find((s) => s.start_min === startMin) ?? null, [chosenSpace, startMin]);

  // Clear dependent picks that no longer exist.
  useEffect(() => {
    if (startMin !== null && !chosenStart && !slotsLoading) setStartMin(null);
  }, [chosenStart, startMin, slotsLoading]);
  useEffect(() => {
    if (minutes !== null && chosenStart && !chosenStart.lengths.includes(minutes)) setMinutes(null);
    if (minutes !== null && !chosenStart && !slotsLoading) setMinutes(null);
  }, [chosenStart, minutes, slotsLoading]);

  // Report the full selection (or null) upward.
  useEffect(() => {
    if (date && chosenSpace && chosenStart && minutes !== null && chosenStart.lengths.includes(minutes)) {
      const service = chosenSpace.services?.find((sv) => sv.id === chosenStart.service_id) ?? null;
      onChangeRef.current({ date, space: chosenSpace, start: chosenStart, minutes, service });
    } else {
      onChangeRef.current(null);
    }
  }, [date, chosenSpace, chosenStart, minutes]);

  function pickDay(d: CalendarDay) {
    if (mode === "change" && blocked(d)) return;
    if (mode === "new" && d.status !== "open") {
      setPopup(d);
      setPopupState(null);
      const wid = d.status === "event" ? d.event?.website_event_id : null;
      if (wid) {
        api<Record<string, EventStatus>>(`/api/reserve/events/status?ids=${encodeURIComponent(wid)}`)
          .then((m) => setPopupState(m[wid]?.state ?? null))
          .catch(() => {});
      }
      return;
    }
    if (d.date !== date) {
      setDate(d.date);
      setStartMin(null);
      setMinutes(null);
    }
  }

  // Lay the window out as week rows, padded to start on Sunday.
  const cells = useMemo(() => {
    if (!days?.length) return [] as (CalendarDay | null)[];
    const lead = weekdayIndex(days[0].date);
    const out: (CalendarDay | null)[] = [...Array(lead).fill(null), ...days];
    while (out.length % 7) out.push(null);
    return out;
  }, [days]);

  const [n1, n2] = stepNumbers;

  return (
    <>
      {/* ── Date ── */}
      {!fixedDate && (
      <section className="rv-step" aria-labelledby="rv-date-h">
        <h2 id="rv-date-h" className="rv-label mb-3">
          {n1}. Date
        </h2>
        {days === null ? (
          <>
            <Loading label="Loading dates" />
            <div className="grid grid-cols-7 gap-1.5 max-w-md">
              {Array.from({ length: 14 }).map((_, i) => (
                <div key={i} className="rv-skel aspect-square" />
              ))}
            </div>
          </>
        ) : calError ? (
          <ErrorNote>{calError}</ErrorNote>
        ) : days.length === 0 ? (
          <p className="text-sm opacity-80">No dates are open for online booking right now.</p>
        ) : (
          <div className="max-w-md">
            <div className="grid grid-cols-7 gap-1.5 mb-1.5" aria-hidden="true">
              {WEEK.map((w) => (
                <div key={w} className="text-center text-[10px] tracking-[0.15em] uppercase" style={{ color: "var(--rv-muted)" }}>
                  {w}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Choose a date">
              {cells.map((d, i) => {
                if (!d) return <div key={`b${i}`} aria-hidden="true" />;
                const first = i === 0 || cells.findIndex((c) => c) === i || dayOfMonth(d.date) === 1;
                const selected = d.date === date;
                const isBlocked = blocked(d);
                const statusText = !isBlocked
                  ? ""
                  : mode === "change"
                    ? ", not available"
                    : d.status === "event"
                      ? `, ${d.event?.title ?? "event"}`
                      : ", not available";
                return (
                  <button
                    key={d.date}
                    type="button"
                    className="rv-day"
                    data-status={mode === "change" ? (isBlocked ? "unavailable" : "open") : d.status}
                    aria-pressed={selected}
                    aria-label={`${dateLong(d.date)}${statusText}`}
                    disabled={mode === "change" && isBlocked}
                    onClick={() => pickDay(d)}
                  >
                    {first && <span className="text-[9px] tracking-[0.12em] uppercase opacity-80">{monthShort(d.date)}</span>}
                    <span className="rv-day-num tabular-nums">{dayOfMonth(d.date)}</span>
                    {mode === "new" && d.status === "event" && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1 w-1.5 h-1.5 rounded-full"
                        style={{ background: "var(--rv-accent)" }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {belowCalendar}
      </section>
      )}

      {/* ── Time and length ── */}
      {date && (
        <section className={`rv-step ${fixedDate ? "" : "mt-10"}`} aria-labelledby="rv-time-h">
          <h2 id="rv-time-h" className="rv-label mb-1">
            {n2}. Time
          </h2>
          {fixedDate ? <div className="mb-3" /> : <p className="text-sm opacity-80 mb-4">{dateLong(date)}</p>}

          {slotsLoading && !slots ? (
            <>
              <Loading label="Loading times" />
              <SkeletonRow count={6} />
            </>
          ) : slotsError ? (
            <ErrorNote>{slotsError}</ErrorNote>
          ) : !slots || slots.length === 0 ? (
            <p className="text-sm">
              {noSlots ?? (
                <>
                  Nothing is open for a party of {party} that day. Try another date, or{" "}
                  <a className="rv-link" href={telHref(phone)}>
                    call us
                  </a>
                  .
                </>
              )}
              {onWaitlist && date && dayWaitlist === date && (
                <>
                  {" "}
                  <button type="button" className="rv-link" onClick={() => onWaitlist(date)}>
                    Join the waitlist for this day
                  </button>
                  .
                </>
              )}
            </p>
          ) : (
            <div className={slotsLoading ? "opacity-60 transition-opacity" : ""}>
              {/* Where */}
              <div className="mb-6">
                <h3 className="text-sm mb-2">Where</h3>
                <div className="flex flex-wrap gap-2">
                  {slots.map((s) => {
                    const k = spaceKey(s);
                    return (
                      <Choice
                        key={k}
                        pressed={space === k}
                        lockedLabel={slots.length === 1 ? "The only space open for your party" : undefined}
                        onClick={() => {
                          if (space !== k) {
                            setSpace(k);
                            setStartMin(null);
                            setMinutes(null);
                          }
                        }}
                      >
                        {spaceLabel(s)}
                      </Choice>
                    );
                  })}
                </div>
              </div>

              {/* Start */}
              {chosenSpace && (
                <div className="mb-6 rv-step">
                  <h3 className="text-sm mb-2">Start time</h3>
                  {(() => {
                    const startButton = (st: SlotStart) => (
                      <Choice
                        key={st.start_min}
                        pressed={startMin === st.start_min}
                        onClick={() => {
                          setStartMin(st.start_min);
                          if (minutes !== null && !st.lengths.includes(minutes)) setMinutes(null);
                        }}
                      >
                        {time12(st.start_min)}
                      </Choice>
                    );
                    const grid = "grid grid-cols-3 sm:grid-cols-4 gap-2";
                    const grouped = groupStarts(chosenSpace);
                    if (!grouped) return <div className={grid}>{chosenSpace.starts.map(startButton)}</div>;
                    return (
                      <div className="space-y-5">
                        {grouped.multiple && (
                          <p className="text-sm opacity-80">We have more than one service this day. Pick a time under the one you want.</p>
                        )}
                        {grouped.groups.map((g) => {
                          const headingId = `rv-svc-${spaceKey(chosenSpace).replace(":", "-")}-${g.key}`;
                          const heading = g.service ? serviceHeading(g.service) : "";
                          return (
                            <div key={g.key}>
                              {g.service && (
                                <div className="flex items-baseline justify-between gap-3 mb-2">
                                  <h4 id={headingId} className="text-sm font-medium tracking-wide">
                                    {heading}
                                  </h4>
                                  <ServiceInfoButton heading={heading} description={g.service.description} />
                                </div>
                              )}
                              <div
                                className={grid}
                                role="group"
                                {...(g.service ? { "aria-labelledby": headingId } : { "aria-label": "Other times" })}
                              >
                                {g.starts.map(startButton)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Length */}
              {chosenStart && (
                <div className="rv-step">
                  <h3 className="text-sm mb-2">How long would you like to stay?</h3>
                  <div className="flex flex-wrap gap-2">
                    {chosenStart.lengths.map((len) => (
                      <Choice key={len} pressed={minutes === len} onClick={() => setMinutes(len)}>
                        {lengthLabel(len)}
                      </Choice>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ── Day pop-ups ── */}
      <Modal
        open={!!popup && popup.status === "unavailable"}
        onClose={() => setPopup(null)}
        size="sm"
        title="Reservations aren't available on this day."
      >
        <p className="mb-6 opacity-90">The space is still available to rent for a private event.</p>
        <Link href={PRIVATE_EVENT_HREF} className="rv-btn w-full">
          Ask about a private event
        </Link>
        {onWaitlist && popup?.waitlist === true && (
          <>
            <p className="mt-6 mb-3 opacity-90">Hoping a table opens up? We&apos;ll email you if one does.</p>
            <button
              type="button"
              className="rv-btn rv-btn-ghost w-full"
              onClick={() => {
                const d = popup.date;
                setPopup(null);
                onWaitlist(d);
              }}
            >
              Join the waitlist
            </button>
          </>
        )}
      </Modal>
      <Modal
        open={!!popup && popup.status === "event"}
        onClose={() => setPopup(null)}
        size="sm"
        title={<>We&apos;re hosting {popup?.event?.title ?? "an event"} this day.</>}
      >
        <Link
          href={popup?.event?.website_event_id ? `/events?event=${encodeURIComponent(popup.event.website_event_id)}` : "/events"}
          className="rv-btn w-full mt-2"
        >
          {popupState === "scheduled" ? "See event details" : "Reserve for this event"}
        </Link>
      </Modal>
    </>
  );
}
