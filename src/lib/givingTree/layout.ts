// ─── Where things go on the tree (12) ─────────────────────────────────────────
//
// Positions come from data, never hand-placed markup. The tree is a tall box,
// 100 wide by 170 high, so it fills a phone screen, shaped as three stacked
// tiers. Zones are horizontal bands sized so each holds a similar number of
// ornaments. An opportunity with its own tree_x / tree_y (stored as percent of
// the tree's width and height) keeps it; everything else is auto-placed
// inside its zone. Pure, so it is stable: the same opportunities always land
// in the same spots.

import type { OppType } from "./types";

/** The tree box, in tree units. */
export const TREE = { width: 100, height: 170, centerX: 50, trunkTop: 162 } as const;

/** The three tiers, top to bottom: where each starts and ends, and its half-width there. */
export const TIERS: { top: number; bottom: number; topHalf: number; bottomHalf: number }[] = [
  { top: 4, bottom: 76, topHalf: 0, bottomHalf: 38 },
  { top: 60, bottom: 122, topHalf: 12, bottomHalf: 42 },
  { top: 108, bottom: 162, topHalf: 16, bottomHalf: 47 },
];

/** Zones top to bottom, as bands of the tree's height (one per tier). */
export const ZONES: { key: OppType; y0: number; y1: number }[] = [
  { key: "volunteer", y0: 12, y1: 76 },
  { key: "gift", y0: 76, y1: 122 },
  { key: "cash", y0: 122, y1: 160 },
];

export type ZoneBand = { key: OppType; y0: number; y1: number };

/**
 * The bands the tree is split into for the zones that have ornaments. With all
 * three in use each keeps its own tier. With fewer, the zones in use share the
 * whole tree by area (in proportion to how many ornaments each has, never less
 * than a fair slice), so a quiet season never leaves part of the tree bare.
 */
export function zoneBands(counts: Partial<Record<OppType, number>>): ZoneBand[] {
  const active = ZONES.filter((z) => (counts[z.key] ?? 0) > 0);
  if (active.length === 0 || active.length === ZONES.length) return ZONES.map((z) => ({ ...z }));
  const top = ZONES[0].y0;
  const bottom = ZONES[ZONES.length - 1].y1;
  const total = active.reduce((n, z) => n + (counts[z.key] ?? 0), 0);
  const weights = active.map((z) => Math.max(counts[z.key] ?? 0, total / (2 * active.length)));
  const wSum = weights.reduce((a, b) => a + b, 0);
  // Cumulative area of the tree from the top, in half-unit steps.
  const step = 0.5;
  const ys: number[] = [];
  const area: number[] = [];
  let acc = 0;
  for (let y = top; y <= bottom; y += step) {
    acc += 2 * halfWidthAt(y) * step;
    ys.push(y);
    area.push(acc);
  }
  const out: ZoneBand[] = [];
  let y0 = top;
  let wAcc = 0;
  active.forEach((z, i) => {
    wAcc += weights[i];
    let y1 = bottom;
    if (i < active.length - 1) {
      const target = (wAcc / wSum) * acc;
      const k = area.findIndex((a) => a >= target);
      y1 = Math.round((k < 0 ? bottom : ys[k]) * 10) / 10;
    }
    out.push({ key: z.key, y0, y1 });
    y0 = y1;
  });
  return out;
}

/** Count of items in each zone. */
export function zoneCounts(items: { zone: OppType }[]): Partial<Record<OppType, number>> {
  const c: Partial<Record<OppType, number>> = {};
  for (const i of items) c[i.zone] = (c[i.zone] ?? 0) + 1;
  return c;
}

/** Room left clear at the top of each zone for its label. */
export const LABEL_ROOM = 5;

export function zoneOf(key: OppType) {
  return ZONES.find((z) => z.key === key)!;
}

/** Half the tree's width at a given height (the widest tier there). */
export function halfWidthAt(y: number): number {
  let hw = 0;
  for (const t of TIERS) {
    if (y < t.top || y > t.bottom) continue;
    hw = Math.max(hw, t.topHalf + ((t.bottomHalf - t.topHalf) * (y - t.top)) / (t.bottom - t.top));
  }
  return hw;
}

/** The widest the tree gets anywhere in a band (for fitting the view to it). */
export function zoneHalfWidth(key: OppType | ZoneBand): number {
  const z = typeof key === "string" ? zoneOf(key) : key;
  let hw = 0;
  for (let y = z.y0; y <= z.y1; y += 0.5) hw = Math.max(hw, halfWidthAt(y));
  return hw;
}

/** Each tier as an SVG path in tree units: straight sides, a gently curved hem. */
export function tierPaths(): string[] {
  const c = TREE.centerX;
  return TIERS.map(
    (t) =>
      `M ${c - t.topHalf} ${t.top} L ${c + t.topHalf} ${t.top} L ${c + t.bottomHalf} ${t.bottom} ` +
      `Q ${c} ${t.bottom + 6} ${c - t.bottomHalf} ${t.bottom} Z`
  );
}

/** Stored positions are percent of the tree's width and height; tree units are not. */
export const toUnits = (xPct: number, yPct: number) => ({ x: xPct, y: (yPct * TREE.height) / 100 });
export const toPercent = (x: number, y: number) => ({ x: Math.round(x * 10) / 10, y: Math.round(((y * 100) / TREE.height) * 10) / 10 });

/**
 * Grid points inside a zone band for ornaments `s` apart (offset rows, like a
 * hex grid), kept `s`-sized clear of the edges. A smaller `step` gives a finer
 * grid of candidate spots with the same margins.
 */
function pointsAt(zone: { y0: number; y1: number }, s: number, step = s): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let row = 0;
  for (let y = zone.y0 + LABEL_ROOM + s * 0.6; y <= zone.y1 - s * 0.4; y += step * 0.87, row++) {
    // The narrower of this row's top and bottom edge, so ornaments stay inside a slanted side.
    const hw = Math.min(halfWidthAt(y - s * 0.4), halfWidthAt(y + s * 0.4) || halfWidthAt(y)) - s * 0.42;
    if (hw <= 0) continue;
    const offset = row % 2 ? step / 2 : 0;
    for (let x = TREE.centerX - hw + ((hw * 2) % step) / 2 + offset; x <= TREE.centerX + hw + 0.001; x += step) {
      out.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    }
  }
  return out;
}

/**
 * Farthest-point picks: start near the top middle, then keep taking the spot
 * farthest from every spot taken so far. Few ornaments end up spread over the
 * whole band instead of bunched in one corner of it.
 */
function spread(cands: { x: number; y: number }[], count: number, topY: number): { x: number; y: number }[] {
  const d2 = (a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  let first = 0;
  for (let i = 1; i < cands.length; i++) if (d2(cands[i], { x: TREE.centerX, y: topY }) < d2(cands[first], { x: TREE.centerX, y: topY })) first = i;
  const picked = [cands[first]];
  const near = cands.map((c) => d2(c, cands[first]));
  while (picked.length < count) {
    let best = -1;
    for (let i = 0; i < cands.length; i++) if (best < 0 || near[i] > near[best]) best = i;
    const p = cands[best];
    picked.push(p);
    for (let i = 0; i < cands.length; i++) near[i] = Math.min(near[i], d2(cands[i], p));
  }
  // Reading order, top to bottom, so sort order still runs down the tree.
  return picked.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** The biggest spacing that fits `count` ornaments into a band, and their spots, spread across it. */
export function autoPlace(zoneKey: OppType | ZoneBand, count: number): { spacing: number; points: { x: number; y: number }[] } {
  const zone = typeof zoneKey === "string" ? zoneOf(zoneKey) : zoneKey;
  if (count <= 0) return { spacing: 12, points: [] };
  // Leave some room to spare (about 1.6 spots per ornament) so they scatter
  // over the whole band instead of packing it edge to edge; a crowded band
  // falls back to the tightest fit.
  let s = 18;
  let pts = pointsAt(zone, s);
  while (pts.length < Math.ceil(count * 1.6) && s > 7) {
    s -= 0.25;
    pts = pointsAt(zone, s);
  }
  while (pts.length < count && s > 2) {
    s -= 0.25;
    pts = pointsAt(zone, s);
  }
  if (pts.length > count) {
    // More room than needed: spread them over a finer grid of spots, as long
    // as no two end up closer than the spacing allows.
    const picked = spread(pointsAt(zone, s, Math.max(1.5, s / 4)), count, zone.y0);
    let ok = true;
    for (let i = 0; i < picked.length && ok; i++)
      for (let j = i + 1; j < picked.length; j++) if (Math.hypot(picked[i].x - picked[j].x, picked[i].y - picked[j].y) < s * 0.98) ok = false;
    pts = ok ? picked : spread(pts, count, zone.y0);
  }
  return { spacing: s, points: pts.slice(0, count) };
}

/**
 * Place every opportunity, in tree units. Auto-placed ones fill their zone in
 * sort order; the slot an opportunity gets is fixed by its order among ALL of
 * the zone's opportunities (open or not), so claiming one never shuffles the
 * others.
 */
export function placeOrnaments<T extends { id: string; zone: OppType; x: number | null; y: number | null }>(
  items: T[],
  opts: { mixed?: boolean } = {}
): Map<string, { x: number; y: number; size: number }> {
  const out = new Map<string, { x: number; y: number; size: number }>();
  // Mixed: every kind of ornament shares the whole tree (icons tell them apart).
  const bands: ZoneBand[] = opts.mixed
    ? [{ key: "gift", y0: ZONES[0].y0, y1: ZONES[ZONES.length - 1].y1 }]
    : zoneBands(zoneCounts(items));
  for (const z of bands) {
    const inZone = opts.mixed ? items : items.filter((i) => i.zone === z.key);
    const { spacing, points } = autoPlace(z, inZone.length);
    const size = Math.min(12, spacing * 0.8);
    inZone.forEach((item, i) => {
      if (item.x != null && item.y != null) out.set(item.id, { ...toUnits(item.x, item.y), size });
      else out.set(item.id, { ...points[i], size });
    });
  }
  return out;
}

/**
 * Stars on a sunflower spiral, oldest in the middle. The field simply grows
 * outward as more stars arrive and stars never overlap, however many there
 * are. Flattened a little so the sky is wider than it is tall.
 */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
export const STAR_SPACING = 7;

export function starPosition(index: number): { x: number; y: number } {
  const r = STAR_SPACING * Math.sqrt(index + 0.5);
  const a = index * GOLDEN_ANGLE;
  return { x: Math.round(r * Math.cos(a) * 1.35 * 10) / 10, y: Math.round(r * Math.sin(a) * 0.8 * 10) / 10 };
}
