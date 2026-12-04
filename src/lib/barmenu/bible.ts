// Website menus, part 2: cocktail-card chapters straight from a Bible testament.
//
// A "From the Bible" chapter on /menu shows the cocktails of one or more testament chapters (Refreshing + Milk Punches,
// say) as the site's photo cards. Every word comes from the Bible — name, tag line, flavor description, ingredients,
// notable notes — and the price from Toast, so the website says exactly what the printed menu says. The photo is the
// one the owner picked for that cocktail in the website admin; else the bar's photo in the Bible; else a card photo on
// the site with the same name.
//
// Pure (no server-only code) so the admin, the page and the tests share it.

import type { MenuItem, MenuTab } from "@/types";

export interface BibleCocktail {
  id: number; name: string; tag_line: string; flavor: string; ingredients: string; notable_notes: string;
  price: number | null; photo: { v: string } | null;
}
export interface BibleChapter { id: number; name: string; testament_id: number; testament_name: string; cocktails: BibleCocktail[] }
export interface BibleTestament { id: number; name: string; active: boolean; chapters: { id: number; name: string; count: number }[] }

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);

export function sanitizeChapters(raw: unknown): BibleChapter[] | null {
  const list = raw && typeof raw === "object" ? (raw as { chapters?: unknown }).chapters : null;
  if (!Array.isArray(list)) return null;
  const out: BibleChapter[] = [];
  for (const c of list.slice(0, 40)) {
    if (!c || typeof c !== "object") continue;
    const co = c as Record<string, unknown>;
    const id = int(co.id);
    if (!id) continue;
    const cocktails: BibleCocktail[] = [];
    for (const k of (Array.isArray(co.cocktails) ? co.cocktails : []).slice(0, 80)) {
      if (!k || typeof k !== "object") continue;
      const ko = k as Record<string, unknown>;
      const kid = int(ko.id);
      const name = str(ko.name, 120);
      if (!kid || !name) continue;
      const ph = ko.photo && typeof ko.photo === "object" ? (ko.photo as Record<string, unknown>) : null;
      const v = ph && typeof ph.v === "string" && /^[0-9a-f]{4,32}$/i.test(ph.v) ? ph.v : null;
      cocktails.push({
        id: kid, name, tag_line: str(ko.tag_line, 400), flavor: str(ko.flavor, 200), ingredients: str(ko.ingredients, 600),
        notable_notes: str(ko.notable_notes, 2000),
        price: typeof ko.price === "number" && ko.price > 0 && ko.price < 10000 ? Math.round(ko.price * 100) / 100 : null,
        photo: v ? { v } : null,
      });
    }
    out.push({ id, name: str(co.name, 80), testament_id: int(co.testament_id) ?? 0, testament_name: str(co.testament_name, 120), cocktails });
  }
  return out;
}

export function sanitizeTestaments(raw: unknown): BibleTestament[] | null {
  const list = raw && typeof raw === "object" ? (raw as { testaments?: unknown }).testaments : null;
  if (!Array.isArray(list)) return null;
  return list.filter((t): t is Record<string, unknown> => !!t && typeof t === "object" && !!int((t as Record<string, unknown>).id)).map((t) => ({
    id: t.id as number, name: str(t.name, 120), active: t.active === true,
    chapters: (Array.isArray(t.chapters) ? t.chapters : []).filter((c) => c && int(c.id)).map((c) => ({ id: c.id, name: str(c.name, 80), count: typeof c.count === "number" ? c.count : 0 })),
  }));
}

/** "15", or "15.50". */
const priceText = (n: number | null) => (n === null ? "" : Number.isInteger(n) ? String(n) : n.toFixed(2));

/**
 * The cards for one "From the Bible" chapter tab, in the chapters' order then each chapter's own order. A cocktail in
 * two of the picked chapters shows once.
 *   byName: a card photo on the site with the same name (the last resort)
 */
export function bibleItems(tab: MenuTab, chapters: BibleChapter[], byName: (name: string) => string | undefined = () => undefined): MenuItem[] {
  const picked = tab.live?.photos ?? {};
  const ids = tab.live?.chapterIds ?? [];
  const byId = new Map(chapters.map((c) => [c.id, c]));
  const hidden = new Set(tab.live?.hiddenCocktails ?? []);
  const seen = new Set<number>();
  const out: MenuItem[] = [];
  // pick: exactly these cocktails from the chosen chapters, in this order (the printed menu's order, say).
  const all = new Map<number, BibleCocktail>();
  for (const chId of ids) for (const c of byId.get(chId)?.cocktails ?? []) if (!all.has(c.id)) all.set(c.id, c);
  const pick = tab.live?.pick;
  const ordered: BibleCocktail[] = Array.isArray(pick) && pick.length ? pick.map((id) => all.get(id)).filter((c): c is BibleCocktail => !!c) : Array.from(all.values());
  {
    for (const c of ordered) {
      if (seen.has(c.id) || hidden.has(c.id)) continue;
      seen.add(c.id);
      out.push({
        id: `b-${tab.id}-${c.id}`,
        tabId: tab.id,
        title: c.name,
        price: priceText(c.price) || undefined,
        carouselImageUrl: picked[String(c.id)] || (c.photo ? `/api/menu-photo/${c.id}?v=${c.photo.v}` : byName(c.name)),
        alt: `${c.name} cocktail`,
        tagLine: c.tag_line || undefined,
        tastingNotes: c.flavor || undefined,
        ingredients: c.ingredients || undefined,
        notableNotes: c.notable_notes || undefined,
        order: out.length,
        active: true,
      });
    }
  }
  return out;
}
