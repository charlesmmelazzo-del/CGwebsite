// Website menus: the /menu page's "Live from Toast" tabs, built from the Bible's guest-safe bar menus feed
// (GET <BIBLE_API_URL>/api/public/website-menu) and what the owner set for each tab in the website admin.
//
// Pure (no server-only code) so the admin, the page and the tests share one rule.
//
//   - A tab lists Toast menus and/or sections (sources). A whole menu brings every section it has, in Toast's order,
//     including sections added to Toast later, so a new group on Toast reaches the website on its own.
//   - Items hidden in Toast never reach the feed; what's on Toast is what's on the page, every night.
//   - Prices show only when the tab allows it. Spirit prices never reach the website at all (the Bible withholds them).
//   - 86'd bottles (spirits) show as normal, with a "Currently out" tag, or not at all.
//   - A section can be renamed, given a note, or hidden; an item can be hidden.
//
// Coming soon (comingSoonOf / scheduleTabs): a tab with a launch date in the future shows as a preview with the date;
// on the day it becomes a normal tab and the tab it replaces disappears, with nobody touching the website.

import type { BarTabConfig, BarSection, ComposedBarTab, MenuItem, MenuTab } from "@/types";

export interface FeedPrice { label: string | null; price: number }
/** The Bible's printed-menu words for a cocktail on Toast (matched by the Bible), and its photo version. */
export interface FeedCard { cocktail_id: number; tag_line: string; flavor: string; ingredients: string; notable_notes: string; photo: string | null }
export interface FeedItem { id: string; name: string; description: string; prices: FeedPrice[]; ordinal: number; out?: boolean; hidden?: boolean; card?: FeedCard }
export interface FeedSection { id: string; name: string; parent: string | null; ordinal: number; hidden?: boolean; items: FeedItem[] }
export interface FeedMenu { id: string; name: string; prices_withheld: boolean; ordinal: number; sections: FeedSection[] }
export interface BarFeed { updated_at: string | null; menu_read_at: string | null; menus: FeedMenu[] }

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const idOk = (v: unknown, kind: string): v is string => typeof v === "string" && new RegExp(`^${kind}_[0-9a-f]{6,32}$`, "i").test(v);

/** Keep only well-formed, guest-safe fields from whatever the Bible sent (null when it isn't a feed at all). */
export function sanitizeFeed(raw: unknown): BarFeed | null {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as BarFeed).menus)) return null;
  const r = raw as Record<string, unknown>;
  const menus: FeedMenu[] = [];
  for (const m of (r.menus as unknown[]).slice(0, 50)) {
    if (!m || typeof m !== "object") continue;
    const mo = m as Record<string, unknown>;
    if (!idOk(mo.id, "m") || !str(mo.name, 80)) continue;
    const withheld = mo.prices_withheld === true;
    const sections: FeedSection[] = [];
    for (const s of (Array.isArray(mo.sections) ? mo.sections : []).slice(0, 100)) {
      if (!s || typeof s !== "object") continue;
      const so = s as Record<string, unknown>;
      if (!idOk(so.id, "s") || !str(so.name, 80)) continue;
      const items: FeedItem[] = [];
      for (const it of (Array.isArray(so.items) ? so.items : []).slice(0, 400)) {
        if (!it || typeof it !== "object") continue;
        const io = it as Record<string, unknown>;
        if (!idOk(io.id, "i") || !str(io.name, 100)) continue;
        const prices = withheld ? [] : (Array.isArray(io.prices) ? io.prices : [])
          .filter((p): p is { label?: unknown; price: number } => !!p && typeof p === "object" && typeof (p as { price?: unknown }).price === "number" && (p as { price: number }).price > 0 && (p as { price: number }).price < 10000)
          .slice(0, 6)
          .map((p) => ({ label: str(p.label, 30) || null, price: Math.round(p.price * 100) / 100 }));
        const co = io.card && typeof io.card === "object" && !withheld ? (io.card as Record<string, unknown>) : null;
        const card: FeedCard | undefined = co && typeof co.cocktail_id === "number" ? {
          cocktail_id: co.cocktail_id, tag_line: str(co.tag_line, 400), flavor: str(co.flavor, 200), ingredients: str(co.ingredients, 600),
          notable_notes: str(co.notable_notes, 2000), photo: typeof co.photo === "string" && /^[0-9a-f]{4,32}$/i.test(co.photo) ? co.photo : null,
        } : undefined;
        items.push({ id: io.id, name: str(io.name, 100), description: str(io.description, 600), prices, ordinal: typeof io.ordinal === "number" ? io.ordinal : items.length, out: io.out === true, hidden: io.hidden === true, ...(card ? { card } : {}) });
      }
      sections.push({ id: so.id, name: str(so.name, 80), parent: idOk(so.parent, "s") ? so.parent : null, ordinal: typeof so.ordinal === "number" ? so.ordinal : sections.length, hidden: so.hidden === true, items });
    }
    menus.push({ id: mo.id, name: str(mo.name, 80), prices_withheld: withheld, ordinal: typeof mo.ordinal === "number" ? mo.ordinal : menus.length, sections });
  }
  const at = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);
  return { updated_at: at(r.updated_at), menu_read_at: at(r.menu_read_at), menus };
}

/** "15", "15.50", or "Glass 12 / Bottle 44". */
export function priceText(prices: FeedPrice[]): string {
  const one = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
  return prices.map((p) => (p.label ? `${p.label} ${one(p.price)}` : one(p.price))).join(" / ");
}

/** The sections a tab takes, in order, with the menu each came from. A section is taken once. */
export function sourcedSections(cfg: BarTabConfig | null | undefined, feed: BarFeed): { section: FeedSection; menu: FeedMenu }[] {
  const out: { section: FeedSection; menu: FeedMenu }[] = [];
  const taken = new Set<string>();
  const bySection = new Map<string, { section: FeedSection; menu: FeedMenu }>();
  feed.menus.forEach((m) => m.sections.forEach((s) => bySection.set(s.id, { section: s, menu: m })));
  for (const src of cfg?.sources ?? []) {
    const menu = feed.menus.find((m) => m.id === src);
    const list = menu ? menu.sections.map((s) => ({ section: s, menu })) : bySection.has(src) ? [bySection.get(src)!] : [];
    // A section brings its own subsections (Toast subgroups) along with it.
    if (!menu && bySection.has(src) && !cfg?.exact) bySection.get(src)!.menu.sections.filter((s) => s.parent === src).forEach((s) => list.push({ section: s, menu: bySection.get(src)!.menu }));
    for (const x of list) if (!taken.has(x.section.id)) { taken.add(x.section.id); out.push(x); }
  }
  return out;
}

export interface PhotoLookup { (name: string): string | undefined }
const nameKey = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’'`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Name → photo, from the site's cocktail cards (same name, ignoring case and punctuation). */
export function photoLookup(cards: { title: string; carouselImageUrl?: string; imageUrl?: string }[]): PhotoLookup {
  const m = new Map<string, string>();
  for (const c of cards) { const url = c.carouselImageUrl || c.imageUrl; const k = nameKey(c.title || ""); if (url && k && !m.has(k)) m.set(k, url); }
  return (name) => m.get(nameKey(name));
}

/** Build one "Live from Toast" tab. A null feed gives an empty tab (the page keeps the last good feed, so that's rare). */
export function composeBarTab(cfg: BarTabConfig | null | undefined, feed: BarFeed | null, photos?: PhotoLookup, { staged = false }: { staged?: boolean } = {}): ComposedBarTab {
  const showPrices = cfg?.showPrices !== false;
  const outMode = cfg?.outOfStock ?? "tag";
  if (!feed) return { sections: [], itemCount: 0, collapsed: false, showPrices, pricesWithheld: false, updatedAt: null };
  const hiddenS = new Set(cfg?.hiddenSections ?? []);
  const hiddenI = new Set(cfg?.hiddenItems ?? []);
  const sections: BarSection[] = [];
  let withheld = false;
  for (const { section, menu } of sourcedSections(cfg, feed)) {
    if (hiddenS.has(section.id) || (section.parent && hiddenS.has(section.parent))) continue;
    if (section.hidden && !staged) continue;
    if (menu.prices_withheld) withheld = true;
    const items = section.items
      .filter((it) => !hiddenI.has(it.id) && !(it.out && outMode === "hide") && !(it.hidden && !staged))
      .map((it) => ({
        id: it.id,
        name: it.name,
        description: it.description,
        price: showPrices && !menu.prices_withheld ? priceText(it.prices) : "",
        out: !!it.out && outMode === "tag",
        ...(cfg?.showPhotos && photos?.(it.name) ? { imageUrl: photos(it.name) } : {}),
      }));
    if (!items.length) continue;
    sections.push({
      id: section.id,
      heading: str(cfg?.labels?.[section.id], 80) || section.name,
      note: str(cfg?.notes?.[section.id], 300),
      sub: !!section.parent,
      items,
    });
  }
  const itemCount = sections.reduce((n, s) => n + s.items.length, 0);
  const collapsed = typeof cfg?.collapsed === "boolean" ? cfg.collapsed : itemCount > 20;
  return { sections, itemCount, collapsed, showPrices, pricesWithheld: withheld, updatedAt: feed.menu_read_at };
}

// ── Photo cards from Toast ───────────────────────────────────────────────────

/**
 * A "Live from Toast" section shown as photo cards (the seasonal cocktails): Toast decides what's on it, its order, name
 * and price; the Bible gives the words from the printed menu (tag line, flavor description, ingredients, notable notes)
 * and its photo. Photo: the one picked in the website admin for that item, else the Bible's, else a card on the site
 * with the same name. staged: show groups and items still hidden in Toast (a menu staged for its launch day).
 */
export function toastCardItems(tab: MenuTab, feed: BarFeed | null, byName: PhotoLookup = () => undefined, { staged = false }: { staged?: boolean } = {}): MenuItem[] {
  if (!feed) return [];
  const cfg = tab.live ?? {};
  const showPrices = cfg.showPrices !== false;
  const hiddenS = new Set(cfg.hiddenSections ?? []);
  const hiddenI = new Set(cfg.hiddenItems ?? []);
  const picked = cfg.photos ?? {};
  const out: MenuItem[] = [];
  const seen = new Set<string>();
  for (const { section, menu } of sourcedSections(cfg, feed)) {
    if (hiddenS.has(section.id) || (section.parent && hiddenS.has(section.parent)) || (section.hidden && !staged)) continue;
    for (const it of section.items) {
      if (seen.has(it.id) || hiddenI.has(it.id) || (it.hidden && !staged)) continue;
      seen.add(it.id);
      const c = it.card;
      out.push({
        id: `t-${tab.id}-${it.id}`,
        tabId: tab.id,
        title: it.name,
        price: showPrices && !menu.prices_withheld ? priceText(it.prices) || undefined : undefined,
        carouselImageUrl: picked[it.id] || (c?.photo ? `/api/menu-photo/${c.cocktail_id}?v=${c.photo}` : byName(it.name)),
        alt: `${it.name} cocktail`,
        tagLine: c?.tag_line || undefined,
        tastingNotes: c?.flavor || undefined,
        ingredients: c?.ingredients || it.description || undefined,
        notableNotes: c?.notable_notes || undefined,
        order: out.length,
        active: true,
      });
    }
  }
  return out;
}

// ── Coming soon ──────────────────────────────────────────────────────────────

const TZ = "America/Chicago";
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/**
 * How a launch date reads to guests, from today (bar time): "Coming Tomorrow", "Coming Monday" within a week, else
 * "Coming Dec 22"; long: "Arriving Monday, December 7".
 */
export function comingSoonOf(launchAt: string | undefined, now: Date = new Date()): MenuTab["comingSoon"] | undefined {
  if (!launchAt || Number.isNaN(Date.parse(launchAt))) return undefined;
  const at = new Date(launchAt);
  if (at.getTime() <= now.getTime()) return undefined;
  const days = Math.round((Date.parse(dayKey(at)) - Date.parse(dayKey(now))) / 86400000);
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long" }).format(at);
  const monthDay = new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric" }).format(at);
  const longDate = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric" }).format(at);
  const short = days <= 0 ? "Coming Later Today" : days === 1 ? "Coming Tomorrow" : days < 7 ? `Coming ${weekday}` : `Coming ${monthDay}`;
  return { launchAt: at.toISOString(), short, long: days <= 0 ? `Arriving later today` : `Arriving ${longDate}` };
}

/** A date picked in the admin ("2026-12-07") → the start of that day in bar time, as ISO. */
export function launchAtFromDate(date: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  // Find the UTC instant that is 00:00 in Chicago on that date (CST -6 / CDT -5).
  for (const off of [6, 5]) {
    const d = new Date(`${date}T${String(off).padStart(2, "0")}:00:00Z`);
    if (dayKey(d) === date && new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "2-digit", hour12: false }).format(d).replace(/^24$/, "00") === "00") return d.toISOString();
  }
  return new Date(`${date}T06:00:00Z`).toISOString();
}
/** ISO → the date in bar time ("2026-12-07"), for the admin's date field. */
export function dateOfLaunch(launchAt: string | undefined): string {
  return launchAt && !Number.isNaN(Date.parse(launchAt)) ? dayKey(new Date(launchAt)) : "";
}

/**
 * The tabs guests see right now, in order: a tab replaced by one that has launched is gone; a tab still coming soon
 * carries comingSoon (and sits right after the tab it replaces when it replaces one).
 */
export function scheduleTabs<T extends MenuTab>(tabs: T[], now: Date = new Date()): T[] {
  const launched = (t: T) => !t.launchAt || Number.isNaN(Date.parse(t.launchAt)) || Date.parse(t.launchAt) <= now.getTime();
  const replacedNow = new Set(tabs.filter((t) => t.active && t.replacesTabId && launched(t)).map((t) => t.replacesTabId!));
  return tabs
    .filter((t) => t.active && !replacedNow.has(t.id))
    .sort((a, b) => a.order - b.order)
    .map((t) => {
      const cs = launched(t) ? undefined : comingSoonOf(t.launchAt, now);
      return cs ? { ...t, comingSoon: cs } : { ...t, comingSoon: undefined };
    });
}
