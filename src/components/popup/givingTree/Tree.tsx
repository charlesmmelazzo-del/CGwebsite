"use client";

// ─── The tree: "Ways to give" ────────────────────────────────────────────────
// Drawn from data: the outline and zones come from lib/givingTree/layout, each
// ornament sits at the position the server worked out for it.

import { forwardRef, useRef } from "react";
import { COPY } from "@/lib/givingTree/copy";
import { LABEL_ROOM, TIERS, TREE, ZONES, halfWidthAt, zoneHalfWidth, type ZoneBand } from "@/lib/givingTree/layout";
import type { OppType, PublicOpportunity, PublicOrnament } from "@/lib/givingTree/types";
import PanZoom, { type PanZoomHandle } from "./PanZoom";
import { TypeIcon } from "./icons";

/** Tree units to content pixels. */
export const UNIT = 10;
export const TREE_W = TREE.width * UNIT;
export const TREE_H = TREE.height * UNIT;

export function ornamentRect(o: PublicOpportunity) {
  const s = o.size * UNIT;
  return { x: o.x * UNIT - s, y: o.y * UNIT - s, w: s * 2, h: s * 2 };
}

/** Small stable numbers from a key, so every ornament keeps its own look. */
function hash(k: string): number {
  let h = 2166136261;
  for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Ornament shape by look: most are felt balls, a few are eggs and cones (as in the art direction). */
export function shapeOf(variant: number): "ball" | "egg" | "cone" {
  if (variant === 4) return "egg";
  if (variant === 8) return "cone";
  return "ball";
}

type Drawn = { key: string; oppId: string; x: number; y: number; size: number; variant: number };

/**
 * A bare, modern branch tree: a thin trunk, one spindly branch reaching out to
 * every ornament (most hang on a thread below their branch, some sit on its
 * tip), a few bare twigs, and thin brass hoops in place of garland.
 */
function branches(drawn: Drawn[]) {
  const c = TREE.centerX;
  const out: { d: string; w: number }[] = [];
  const threads: { x: number; y1: number; y2: number }[] = [];
  for (const a of drawn) {
    const r = a.size / 2;
    const h = hash(a.key.split(":")[0]);
    const dir = a.x >= c ? 1 : -1;
    const reach = Math.abs(a.x - c);
    if (reach < r * 0.6) continue; // Hangs right in front of the trunk.
    const onTip = h < 0.3;
    const thread = 2 + h * 5;
    const yEnd = onTip ? a.y : a.y - r - thread;
    // Branches rise a little as they reach out, like the reference tree.
    const yTrunk = yEnd + Math.min(6, reach * 0.12);
    const xEnd = onTip ? a.x - dir * r * 0.6 : a.x + dir * 1.5;
    out.push({ d: `M ${c} ${yTrunk.toFixed(1)} Q ${(c + (xEnd - c) * 0.55).toFixed(1)} ${(yTrunk - 0.6).toFixed(1)} ${xEnd.toFixed(1)} ${yEnd.toFixed(1)}`, w: 0.55 + (reach / 50) * 0.35 });
    // A bare twig off the branch.
    const tx = c + (xEnd - c) * (0.35 + h * 0.3);
    const ty = yTrunk + (yEnd - yTrunk) * (0.35 + h * 0.3);
    out.push({ d: `M ${tx.toFixed(1)} ${ty.toFixed(1)} L ${(tx + dir * (2 + h * 3)).toFixed(1)} ${(ty - 2 - h * 3).toFixed(1)}`, w: 0.35 });
    if (!onTip) threads.push({ x: a.x, y1: yEnd, y2: a.y - r });
  }
  return { out, threads };
}

/** Thin brass hoops around the trunk: the art direction's take on garland. */
function hoops(): { cy: number; rx: number }[] {
  return [0.3, 0.55, 0.8].map((f) => {
    const cy = TIERS[0].top + (TREE.trunkTop - TIERS[0].top) * f;
    return { cy, rx: halfWidthAt(cy) * 0.9 };
  });
}

export function zoneRect(zone: OppType, zones: ZoneBand[] = ZONES) {
  const z = zones.find((x) => x.key === zone) ?? ZONES.find((x) => x.key === zone)!;
  const half = zoneHalfWidth(z);
  return { x: (TREE.centerX - half) * UNIT, y: z.y0 * UNIT, w: half * 2 * UNIT, h: (z.y1 - z.y0) * UNIT };
}

export function Ornament({ o, at, dim, fresh, onOpen }: { o: PublicOpportunity; at: Drawn; dim: boolean; fresh: boolean; onOpen?: () => void }) {
  // Felt balls come in a few sizes; nothing is written on them (tap to read).
  const px = at.size * UNIT * (0.72 + hash(at.key.split(":")[0]) * 0.28);
  const shape = shapeOf(at.variant);
  const w = shape === "ball" ? px : px * 0.74;
  return (
    <button
      type="button"
      className="gt-ornament"
      data-zone={o.zone}
      data-variant={at.variant}
      data-shape={shape}
      data-dim={dim ? "true" : "false"}
      // Only an ornament that just appeared drops in: not every one, every time a view opens.
      data-fresh={fresh ? "true" : "false"}
      tabIndex={-1}
      aria-hidden="true"
      title={o.title}
      style={{ left: at.x * UNIT, top: at.y * UNIT, width: w, height: px }}
      onClick={onOpen}
    >
      {/* What kind of giving it is: a present, a dollar bill or a heart. */}
      <TypeIcon type={o.type} className="gt-ornament-icon" size={Math.max(8, px * (shape === "cone" ? 0.38 : 0.5))} />
    </button>
  );
}

/**
 * The tree itself, at full size (TREE_W × TREE_H): trunk, branches, pot and
 * ornaments. Drawn inside the zoomable tree view, and on the home screen as
 * a picture (not interactive) that the tree view grows out of.
 */
export function TreeArt({
  opportunities,
  ornaments,
  orgFilter = null,
  typeFilter = null,
  onOpen,
}: {
  opportunities: PublicOpportunity[];
  ornaments?: PublicOrnament[];
  orgFilter?: string | null;
  typeFilter?: OppType | null;
  onOpen?: (o: PublicOpportunity, at?: { x: number; y: number; size: number }) => void;
}) {
  const byId = new Map(opportunities.map((o) => [o.id, o]));
  const drawn =
    ornaments?.filter((a) => byId.has(a.oppId)) ??
    opportunities.map((o, i) => ({ key: o.id, oppId: o.id, x: o.x, y: o.y, size: o.size, variant: i % 10 }));
  const { out: limbs, threads } = branches(drawn);
  const c = TREE.centerX;
  const potTop = TREE.height - 9;
  // Ornaments on the tree when this view first drew it don't drop in; new ones do.
  const seen = useRef<Set<string> | null>(null);
  if (!seen.current && drawn.length) seen.current = new Set(drawn.map((a) => a.key));
  return (
    <>
      <div data-gt-tree-art="" aria-hidden="true" className="absolute left-0 top-0 pointer-events-none" style={{ width: TREE_W, height: TREE_H }} />
      <svg width={TREE_W} height={TREE_H} viewBox={`0 0 ${TREE.width} ${TREE.height}`} className="absolute inset-0" aria-hidden="true">
        {/* Brass hoops, back halves first so the trunk passes in front. */}
        {hoops().map((h, i) => (
          <path key={`hb${i}`} d={`M ${c - h.rx} ${h.cy} A ${h.rx} ${h.rx * 0.12} 0 0 1 ${c + h.rx} ${h.cy}`} fill="none" stroke="var(--gt-brass)" strokeWidth={0.45} opacity={0.7} />
        ))}
        {/* Trunk: a thin tapered stem. */}
        <path d={`M ${c - 0.45} ${TIERS[0].top} L ${c + 0.45} ${TIERS[0].top} L ${c + 1.1} ${potTop} L ${c - 1.1} ${potTop} Z`} fill="var(--gt-trunk)" />
        {limbs.map((l, i) => (
          <path key={i} d={l.d} fill="none" stroke="var(--gt-trunk)" strokeWidth={l.w} strokeLinecap="round" />
        ))}
        {threads.map((t, i) => (
          <line key={`t${i}`} x1={t.x} y1={t.y1} x2={t.x} y2={t.y2} stroke="var(--gt-thread)" strokeWidth={0.18} />
        ))}
        {hoops().map((h, i) => (
          <path key={`hf${i}`} d={`M ${c - h.rx} ${h.cy} A ${h.rx} ${h.rx * 0.12} 0 0 0 ${c + h.rx} ${h.cy}`} fill="none" stroke="var(--gt-brass)" strokeWidth={0.5} />
        ))}
        {/* A felt ball on top instead of a star. */}
        <circle cx={c} cy={TIERS[0].top - 1} r={3.6} fill="var(--gt-topper)" />
        {/* The red pot. */}
        <rect x={c - 8} y={potTop} width={16} height={9} fill="var(--gt-pot)" />
        <ellipse cx={c} cy={potTop} rx={8} ry={1.4} fill="var(--gt-pot-top)" />
      </svg>
          {drawn.map((a) => {
            const o = byId.get(a.oppId)!;
            // Keyed by the pledge count too, so a fresh ongoing ornament hangs itself in.
            return <Ornament key={a.key} o={o} at={a} fresh={!seen.current?.has(a.key)} dim={(!!orgFilter && o.orgId !== orgFilter) || (!!typeFilter && o.type !== typeFilter)} onOpen={onOpen ? () => onOpen(o, a) : undefined} />;
          })}
    </>
  );
}

export default forwardRef<PanZoomHandle, {
  opportunities: PublicOpportunity[];
  /** Every ornament to draw (copies included). Without it, one per opportunity. */
  ornaments?: PublicOrnament[];
  /** Bands for the zones in use; an unused zone gets no label. */
  zones?: ZoneBand[];
  orgFilter: string | null;
  /** Show only this kind of ornament; the rest fade back. */
  typeFilter?: OppType | null;
  onOpen: (o: PublicOpportunity, at?: { x: number; y: number; size: number }) => void;
  onZone: (zone: OppType) => void;
  overlay?: React.ReactNode;
  /** A list sheet covers the lower part of the view. */
  sheetOpen?: boolean;
}>(function Tree({ opportunities, ornaments, zones = ZONES, orgFilter, typeFilter = null, onOpen, onZone, overlay, sheetOpen }, ref) {
  return (
    <PanZoom ref={ref} width={TREE_W} height={TREE_H} maxFitScale={1.2} className="h-full w-full gt-tree-stage" label={COPY.treeTitle} overlay={overlay} loose={sheetOpen} controls={false}>
      {(scale) => (
        <>
          <TreeArt opportunities={opportunities} ornaments={ornaments} orgFilter={orgFilter} typeFilter={typeFilter} onOpen={onOpen} />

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
