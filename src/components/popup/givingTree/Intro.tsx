"use client";

// ─── The opening: three panels in script, revealed by blowing snow ──────────
//
// A quick gust of snow blows across the screen and, like a wipe in a film,
// the panel appears right behind it. Each panel waits long enough to read,
// then the next gust carries in the next one; the last gust wipes through to
// the home screen. A tap brings the next gust straight away; "Skip" goes home.
// With reduced motion on, panels simply fade.

import localFont from "next/font/local";
import { useEffect, useMemo, useRef, useState } from "react";
import { COPY } from "@/lib/givingTree/copy";
import { useReducedMotion } from "./motion";

// Dancing Script (SIL Open Font License, see fonts/OFL.txt), kept in the repo
// rather than fetched from Google Fonts at build time, which fails at random.
export const scriptFont = localFont({
  src: [
    { path: "./fonts/dancing-script-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/dancing-script-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  fallback: ["cursive"],
});

/** One gust, start to finish. Quick, so nobody waits on it. */
export const GUST_MS = 900;
// The flurry is 80% of the screen wide and blows from just off the left edge
// to just off the right at a steady speed. Its middle (the thickest snow)
// reaches the left edge at 22.2% of the way through and the right edge at
// 77.8%: the wipe runs between those moments, so its edge is always buried
// in snow.
const WIPE_DELAY = GUST_MS * 0.222;
const WIPE_MS = GUST_MS * 0.556;

/** Long enough to read the panel, at an easy pace. */
const holdFor = (text: string) => Math.max(3500, text.length * 52);

type Flake = { x: number; y: number; size: number; crystal: boolean; o: number; dur: number; delay: number; spin: number; blur: number };

/**
 * A flurry: hundreds of flakes, thickest through the middle of the gust so
 * they hide the text where it changes, thinning out toward the edges. Stable,
 * so it looks the same every time.
 */
function useFlurry(n: number): Flake[] {
  return useMemo(() => {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: n }, () => {
      // Four randoms averaged: most flakes near the middle, a scatter at the edges.
      const x = ((rnd() + rnd() + rnd() + rnd()) / 4) * 100;
      const crystal = rnd() < 0.3;
      return {
        x,
        y: rnd() * 100,
        size: crystal ? 12 + rnd() * 20 : 5 + rnd() * 16,
        crystal,
        o: 0.7 + rnd() * 0.3,
        dur: 350 + rnd() * 500,
        delay: -rnd() * 800,
        spin: (rnd() < 0.5 ? -1 : 1) * (90 + rnd() * 270),
        blur: rnd() < 0.18 ? 1.2 : 0,
      };
    });
  }, [n]);
}

/** A six-armed snow crystal. */
function Crystal({ size }: { size: number }) {
  return (
    <svg viewBox="-10 -10 20 20" width={size} height={size} aria-hidden="true">
      <g stroke="#fff" strokeWidth={1.6} strokeLinecap="round">
        {[0, 60, 120].map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <line x1={0} y1={-9} x2={0} y2={9} />
            <line x1={0} y1={-5.5} x2={-2.6} y2={-8} />
            <line x1={0} y1={-5.5} x2={2.6} y2={-8} />
            <line x1={0} y1={5.5} x2={-2.6} y2={8} />
            <line x1={0} y1={5.5} x2={2.6} y2={8} />
          </g>
        ))}
      </g>
    </svg>
  );
}

function Gust({ run }: { run: number }) {
  const flakes = useFlurry(650);
  return (
    <div key={run} className="gt-gust" aria-hidden="true" style={{ animationDuration: `${GUST_MS}ms` }}>
      <div className="gt-gust-haze" />
      {flakes.map((f, i) => (
        <span
          key={i}
          className={f.crystal ? "gt-flake gt-flake-crystal" : "gt-flake"}
          style={
            {
              left: `${f.x}%`,
              top: `${f.y}%`,
              width: f.size,
              height: f.size,
              opacity: f.o,
              filter: f.blur ? `blur(${f.blur}px)` : undefined,
              animationDuration: `${f.dur}ms`,
              animationDelay: `${f.delay}ms`,
              "--spin": `${f.spin}deg`,
            } as React.CSSProperties
          }
        >
          {f.crystal && <Crystal size={f.size} />}
        </span>
      ))}
    </div>
  );
}

export default function Intro({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion();
  const panels = COPY.introPanels;
  const [i, setI] = useState(0);
  // The panel being blown away while the new one comes in, and which gust this is.
  const [prev, setPrev] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const [blowing, setBlowing] = useState(!reduced);
  const [leaving, setLeaving] = useState(false);
  const done = useRef(false);

  // Each gust: block taps while it blows, then let the old panel go.
  useEffect(() => {
    if (reduced) return setBlowing(false);
    setBlowing(true);
    const t = window.setTimeout(() => {
      setBlowing(false);
      setPrev(null);
      if (leaving && !done.current) {
        done.current = true;
        onDone();
      }
    }, GUST_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, reduced]);

  // Move on by itself once there's been time to read.
  useEffect(() => {
    if (blowing || leaving) return;
    const t = window.setTimeout(next, holdFor(panels[i]) + (reduced ? 0 : 0));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blowing, leaving, i]);

  function next() {
    if (blowing || leaving) return;
    if (i < panels.length - 1) {
      setPrev(i);
      setI(i + 1);
    } else {
      if (reduced) return onDone();
      setLeaving(true);
    }
    setRun((r) => r + 1);
  }

  const wipeIn = reduced ? undefined : { animation: `gt-wipe-in ${WIPE_MS}ms linear ${WIPE_DELAY}ms both` };
  const wipeOut = reduced ? undefined : { animation: `gt-wipe-out ${WIPE_MS}ms linear ${WIPE_DELAY}ms both` };

  return (
    <div className={`gt-intro ${scriptFont.className}`} onClick={next} role="presentation" style={leaving ? wipeOut : undefined}>
      <button
        type="button"
        className="absolute top-3 right-3 gt-btn gt-btn-small gt-intro-skip z-10"
        onClick={(e) => {
          e.stopPropagation();
          onDone();
        }}
      >
        {COPY.introSkip}
      </button>

      <p className="sr-only" aria-live="polite">
        {panels[i]}
      </p>
      <div className="gt-intro-stack" aria-hidden="true">
        {prev != null && (
          <div key={`out-${run}`} className="gt-intro-panel" style={wipeOut}>
            <p className="gt-written">{panels[prev]}</p>
          </div>
        )}
        <div key={`in-${run}`} className={`gt-intro-panel ${reduced ? "gt-fade-in" : ""}`} style={leaving ? undefined : wipeIn}>
          <p className="gt-written">{panels[i]}</p>
        </div>
      </div>

      <div className="absolute bottom-6 inset-x-0 flex flex-col items-center gap-3" aria-hidden="true">
        <div className="flex gap-2">
          {panels.map((_, n) => (
            <span key={n} className="gt-intro-dot" data-on={n === i ? "true" : "false"} />
          ))}
        </div>
        <span className="gt-intro-hint" style={{ opacity: blowing ? 0 : 0.75 }}>
          {COPY.introContinue}
        </span>
      </div>

      {!reduced && blowing && <Gust run={run} />}
    </div>
  );
}
