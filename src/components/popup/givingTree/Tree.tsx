"use client";

// ─── The tree: "Ways to give" ────────────────────────────────────────────────
// Drawn from data: the outline and zones come from lib/givingTree/layout, each
// ornament sits at the position the server worked out for it.

import { forwardRef } from "react";
import { COPY } from "@/lib/givingTree/copy";
import { LABEL_ROOM, TIERS, TREE, ZONES, tierPaths, zoneHalfWidth, type ZoneBand } from "@/lib/givingTree/layout";
import type { OppType, PublicOpportunity, PublicOrnament } from "@/lib/givingTree/types";
import PanZoom, { type PanZoomHandle } from "./PanZoom";

/** Tree units to content pixels. */
export const UNIT = 10;
export const TREE_W = TREE.width * UNIT;
export const TREE_H = TREE.height * UNIT;

export function ornamentRect(o: PublicOpportunity) {
  const s = o.size * UNIT;
  return { x: o.x * UNIT - s, y: o.y * UNIT - s, w: s * 2, h: s * 2 };
}

/** Swags of garland: each one dips across a tier, from one side to the other. */
function garlands(): { d: string }[] {
  const out: { d: string }[] = [];
  TIERS.forEach((t, i) => {
    // Two swags on the tall top tier, one lower down on each of the others.
    const rows = i === 0 ? [0.45, 0.8] : [0.6];
    rows.forEach((f, j) => {
      const yl = t.top + (t.bottom - t.top) * (f - 0.12);
      const yr = t.top + (t.bottom - t.top) * (f + 0.08);
      const half = (y: number) => t.topHalf + ((t.bottomHalf - t.topHalf) * (y - t.top)) / (t.bottom - t.top);
      const flip = (i + j) % 2 === 1;
      const [ya, yb] = flip ? [yr, yl] : [yl, yr];
      const xa = TREE.centerX - half(ya) * 0.96;
      const xb = TREE.centerX + half(yb) * 0.96;
      const sag = (t.bottom - t.top) * 0.18;
      out.push({ d: `M ${xa.toFixed(1)} ${ya.toFixed(1)} Q ${TREE.centerX} ${((ya + yb) / 2 + sag).toFixed(1)} ${xb.toFixed(1)} ${yb.toFixed(1)}` });
    });
  });
  return out;
}

export function zoneRect(zone: OppType, zones: ZoneBand[] = ZONES) {
  const z = zones.find((x) => x.key === zone) ?? ZONES.find((x) => x.key === zone)!;
  const half = zoneHalfWidth(z);
  return { x: (TREE.centerX - half) * UNIT, y: z.y0 * UNIT, w: half * 2 * UNIT, h: (z.y1 - z.y0) * UNIT };
}

export function Ornament({ o, at, dim, onOpen }: { o: PublicOpportunity; at: { x: number; y: number; size: number; variant: number }; dim: boolean; onOpen: () => void }) {
  const px = at.size * UNIT;
  const showSpots = o.type !== "cash" && !o.ongoing && o.spots > 1;
  const pct = o.type === "cash" && o.goalAmount ? Math.min(100, ((o.meterValue ?? 0) / o.goalAmount) * 100) : 0;
  return (
    <button
      type="button"
      className="gt-ornament"
      data-zone={o.zone}
      data-variant={at.variant}
      data-dim={dim ? "true" : "false"}
      tabIndex={-1}
      aria-hidden="true"
      style={{ left: at.x * UNIT, top: at.y * UNIT, width: px, height: px, fontSize: Math.max(7, px * 0.12) }}
      onClick={onOpen}
    >
      <span className="flex flex-col items-center gap-[3px] w-full">
        <span className="gt-ornament-title">{o.title}</span>
        {showSpots && <span style={{ fontSize: "0.8em" }}>{COPY.spotsLeft(o.spotsLeft, o.spots)}</span>}
        {o.type === "cash" && (
          <span className="gt-meter w-[60%]" style={{ height: Math.max(3, px * 0.05) }}>
            <span style={{ width: `${pct}%` }} />
          </span>
        )}
      </span>
    </button>
  );
}

export default forwardRef<PanZoomHandle, {
  opportunities: PublicOpportunity[];
  /** Every ornament to draw (copies included). Without it, one per opportunity. */
  ornaments?: PublicOrnament[];
  /** Bands for the zones in use; an unused zone gets no label. */
  zones?: ZoneBand[];
  orgFilter: string | null;
  onOpen: (o: PublicOpportunity, at?: { x: number; y: number; size: number }) => void;
  onZone: (zone: OppType) => void;
  overlay?: React.ReactNode;
  /** A list sheet covers the lower part of the view. */
  sheetOpen?: boolean;
}>(function Tree({ opportunities, ornaments, zones = ZONES, orgFilter, onOpen, onZone, overlay, sheetOpen }, ref) {
  // Lowest tier first, so each tier above overlaps the one below it.
  const tiers = tierPaths().reverse();
  const byId = new Map(opportunities.map((o) => [o.id, o]));
  const drawn =
    ornaments?.filter((a) => byId.has(a.oppId)) ??
    opportunities.map((o, i) => ({ key: o.id, oppId: o.id, x: o.x, y: o.y, size: o.size, variant: i % 6 }));
  return (
    <PanZoom ref={ref} width={TREE_W} height={TREE_H} maxFitScale={1.2} className="h-full w-full" label={COPY.treeTitle} overlay={overlay} loose={sheetOpen} controls={false}>
      {(scale) => (
        <>
          <svg width={TREE_W} height={TREE_H} viewBox={`0 0 ${TREE.width} ${TREE.height}`} className="absolute inset-0" aria-hidden="true">
            <rect x={TREE.centerX - 5} y={TREE.trunkTop - 2} width={10} height={TREE.height - TREE.trunkTop + 2} fill="var(--gt-trunk)" />
            <defs>
              <linearGradient id="gt-tier" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="var(--gt-tree-dark)" />
                <stop offset="0.45" stopColor="var(--gt-tree)" />
                <stop offset="1" stopColor="var(--gt-tree-dark)" />
              </linearGradient>
            </defs>
            {/* A pot for the trunk to stand in. */}
            <path d={`M ${TREE.centerX - 9} ${TREE.height - 5} L ${TREE.centerX + 9} ${TREE.height - 5} L ${TREE.centerX + 7} ${TREE.height} L ${TREE.centerX - 7} ${TREE.height} Z`} fill="var(--gt-pot)" />
            {tiers.map((d, i) => (
              <path key={i} d={d} fill="url(#gt-tier)" stroke="var(--gt-tree-edge)" strokeWidth={0.6} strokeLinejoin="round" />
            ))}
            {/* Garland: a swag across each tier, with beads along it. */}
            {garlands().map((g, i) => (
              <g key={i}>
                <path d={g.d} fill="none" stroke="var(--gt-garland-gold)" strokeWidth={1.1} strokeLinecap="round" opacity={0.9} />
                <path d={g.d} fill="none" stroke="var(--gt-garland-bead)" strokeWidth={1.6} strokeLinecap="round" strokeDasharray="0.01 3.2" />
              </g>
            ))}
            {/* A star on top. */}
            <polygon
              transform={`translate(${TREE.centerX} ${TIERS[0].top + 1})`}
              points={Array.from({ length: 10 }, (_, i) => {
                const r = i % 2 ? 2.2 : 5;
                const a = (Math.PI / 5) * i - Math.PI / 2;
                return `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`;
              }).join(" ")}
              fill="var(--gt-accent)"
            />
          </svg>
          {drawn.map((a) => {
            const o = byId.get(a.oppId)!;
            // Keyed by the pledge count too, so a fresh ongoing ornament hangs itself in.
            return <Ornament key={a.key} o={o} at={a} dim={!!orgFilter && o.orgId !== orgFilter} onOpen={() => onOpen(o, a)} />;
          })}
          {/* Zone labels: readable when zoomed out, out of the way when zoomed in. */}
          {scale < 1.4 &&
            zones.map((z) => (
                <button
                  key={z.key}
                  type="button"
                  className="gt-zone-label"
                  // Each label sits in the clear strip at the top of its zone.
                  style={{ left: TREE.centerX * UNIT, top: (z.y0 + LABEL_ROOM / 2) * UNIT, fontSize: Math.min(48, 14 / scale) }}
                  onClick={() => onZone(z.key)}
                >
                  {COPY.zoneLabels[z.key]}
                </button>
            ))}
        </>
      )}
    </PanZoom>
  );
});
