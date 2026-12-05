// Website menus: the /menu page laid out the way Toast is (pure, so the tests can call it).
//
//   Category  a Toast menu picked in the admin (Cocktails; Japanese Style Highballs & Free Spirited; Beer, Wine and
//             Cider; Spirits List). The menu's own name is the category's name unless renamed.
//   Section   each top-level Toast group of that menu (Home For The Holidays, Fall Seasonal Menu, Greatest Hits…), a tab.
//   Tab       each subgroup of that group (Refreshing, Slow Sipping, Dessert), a tab inside; a group with items of its
//             own shows them first. A group with no subgroups is a single tab.
//   onePage   (the spirits list) every group on one page, tap to open, with search, instead of a tab each.
//
// A tab is photo cards only when every cocktail on it has a photo; otherwise a text menu where tapping a cocktail opens
// its printed-menu details (the Bible's words). Spirit prices never reach the website; other prices follow the
// category's "show prices" switch.
//
// A sneak peek (a coming-soon menu) is a section inside its category with a SOON badge; on its launch day it takes
// the place of the category's groups whose name contains `replacesName`, with nobody touching the website.

import type { MenuCategory, MenuItem, MenuSection, MenuTab } from "@/types";
import { composeBarTab, comingSoonOf, toastCardItems, type BarFeed, type FeedSection, type PhotoLookup } from "./compose";
import { bibleItems, type BibleChapter } from "./bible";

const tidy = (name: string) => name.replace(/\s+cocktails?$/i, "").trim() || name;
const hasPhoto = (it: MenuItem) => !!(it.carouselImageUrl ?? it.imageUrl);
const hasWords = (it: MenuItem) => !!(it.tagLine || it.tastingNotes || it.notableNotes);

/** One tab from cocktail items: cards when every one has a photo, else a text menu with tap-for-details. */
function cardOrText(base: MenuTab, list: MenuItem[], items: MenuItem[]): MenuTab {
  if (list.length && list.every(hasPhoto)) { items.push(...list); return { ...base, kind: "cocktails" }; }
  return {
    ...base, kind: "toast",
    bar: {
      sections: [{ id: `x-${base.id}`, heading: base.label, note: "", sub: false, items: list.map((it) => ({
        id: it.id, name: it.title, description: it.ingredients || it.description || "", price: it.price ?? "", out: false,
        ...(hasWords(it) ? { detail: it } : {}),
      })) }],
      itemCount: list.length, collapsed: false, showPrices: true, pricesWithheld: false, updatedAt: null,
    },
  };
}

export function buildTree(rows: MenuTab[], feed: BarFeed | null, chapters: BibleChapter[], byName: PhotoLookup, now: Date = new Date()): { categories: MenuCategory[]; items: MenuItem[] } {
  const items: MenuItem[] = [];
  const categories: MenuCategory[] = [];
  const active = rows.filter((r) => r.active).sort((a, b) => a.order - b.order);
  const peeks = active.filter((r) => r.live?.parentId);

  for (const row of active.filter((r) => r.kind === "toast" && !r.live?.parentId)) {
    const cfg = row.live ?? {};
    const hiddenS = new Set(cfg.hiddenSections ?? []);
    const menus = feed ? feed.menus.filter((m) => (cfg.sources ?? []).includes(m.id)) : [];
    const sections: MenuSection[] = [];
    const tabFor = (sec: FeedSection, label: string, withheld: boolean, staged = false): MenuTab | null => {
      const base: MenuTab = { id: `${row.id}-${sec.id}`, label, order: 0, active: true, kind: "toast", live: { ...cfg, sources: [sec.id], exact: true } };
      if (withheld) { const bar = composeBarTab(base.live, feed, undefined, { staged }); return bar.itemCount ? { ...base, bar } : null; }
      const list = toastCardItems(base, feed, byName, { staged }).map((it) => ({ ...it, chapter: label }));
      return list.length ? cardOrText(base, list, items) : null;
    };

    for (const m of menus) {
      if (cfg.onePage) {
        const bar = composeBarTab({ ...cfg, sources: [m.id] }, feed);
        if (bar.itemCount) sections.push({ id: `${row.id}-${m.id}`, label: row.label || m.name, tabs: [{ id: `${row.id}-${m.id}-all`, label: row.label || m.name, order: 0, active: true, kind: "toast", bar }] });
        continue;
      }
      // A subgroup whose parent didn't come through still shows, as a group of its own (never silently dropped).
      const known = new Set(m.sections.map((s) => s.id));
      const tops = m.sections.filter((s) => (!s.parent || !known.has(s.parent)) && !s.hidden && !hiddenS.has(s.id));
      const groupedIds = new Set((cfg.groupAs ?? []).flatMap((x) => x.ids));
      const doneGroups = new Set<string>();
      for (const g of tops) {
        if (groupedIds.has(g.id)) {
          const ga = (cfg.groupAs ?? []).find((x) => x.ids.includes(g.id))!;
          if (doneGroups.has(ga.label)) continue;
          doneGroups.add(ga.label);
          const tabs: MenuTab[] = [];
          for (const id of ga.ids) {
            const member = tops.find((t) => t.id === id);
            if (!member) continue;
            const t = tabFor(member, cfg.labels?.[member.id] || tidy(member.name), m.prices_withheld);
            if (t) tabs.push(t);
          }
          if (tabs.length) sections.push({ id: `${row.id}-ga-${ga.label}`, label: ga.label, tabs });
          continue;
        }
        const label = cfg.labels?.[g.id] || tidy(g.name);
        const subs = m.sections.filter((s) => s.parent === g.id && !s.hidden && !hiddenS.has(s.id));
        const tabs: MenuTab[] = [];
        if (g.items.length) { const t = tabFor(g, label, m.prices_withheld); if (t) tabs.push(t); }
        for (const sub of subs) { const t = tabFor(sub, cfg.labels?.[sub.id] || tidy(sub.name), m.prices_withheld); if (t) tabs.push(t); }
        if (tabs.length) sections.push({ id: `${row.id}-${g.id}`, label, tabs });
      }
    }

    // Sneak peeks in this category.
    for (const p of peeks.filter((x) => x.live?.parentId === row.id)) {
      const pc = p.live ?? {};
      const launched = !!p.launchAt && Date.parse(p.launchAt) <= now.getTime();
      const tabs: MenuTab[] = [];
      // Staged in Toast? Use Toast's group (still hidden there) so the sneak peek is exactly what will launch. Once it's
      // visible on Toast it's a regular group already, so the sneak peek steps aside.
      const key = (pc.toastName ?? "").trim().toLowerCase();
      let staged: { g: FeedSection; m: (typeof menus)[number] } | null = null;
      if (key) for (const m of menus) { const g = m.sections.find((s) => !s.parent && s.name.toLowerCase().includes(key)); if (g) { staged = { g, m }; break; } }
      if (staged && !staged.g.hidden) continue;
      if (staged) {
        const { g, m } = staged;
        const subs = m.sections.filter((s) => s.parent === g.id && !hiddenS.has(s.id));
        if (g.items.length) { const t = tabFor(g, cfg.labels?.[g.id] || tidy(g.name), m.prices_withheld, true); if (t) tabs.push(t); }
        for (const sub of subs) { const t = tabFor(sub, cfg.labels?.[sub.id] || tidy(sub.name), m.prices_withheld, true); if (t) tabs.push(t); }
        const soon = launched ? undefined : comingSoonOf(p.launchAt, now)?.short;
        if (soon) for (const it of items) if (tabs.some((t) => t.id === it.tabId)) it.comingSoon = soon;
        for (const t of tabs) for (const s2 of t.bar?.sections ?? []) for (const bi of s2.items) if (bi.detail && soon) bi.detail = { ...bi.detail, comingSoon: soon };
      }
      if (!staged) (pc.subs ?? []).forEach((sub, i) => {
        const base: MenuTab = { id: `${p.id}-${i}`, label: sub.label, order: i, active: true, kind: "bible", live: { chapterIds: sub.chapterIds, pick: sub.pick, photos: pc.photos } };
        const list = bibleItems(base, chapters, byName).map((it) => ({ ...it, chapter: sub.label, comingSoon: launched ? undefined : comingSoonOf(p.launchAt, now)?.short }));
        if (list.length) tabs.push(cardOrText(base, list, items));
      });
      if (!tabs.length) continue;
      const section: MenuSection = { id: p.id, label: p.label, tabs, ...(launched ? {} : { comingSoon: comingSoonOf(p.launchAt, now) }) };
      if (launched && pc.replacesName) {
        const key = pc.replacesName.toLowerCase();
        const at = sections.findIndex((s) => s.label.toLowerCase().includes(key) || s.tabs.some((t) => t.label.toLowerCase().includes(key)));
        const kept = sections.filter((s) => !(s.label.toLowerCase().includes(key)));
        sections.splice(0, sections.length, ...kept);
        sections.splice(at >= 0 ? Math.min(at, sections.length) : sections.length, 0, section);
      } else sections.push(section);
    }

    if (sections.length) categories.push({ id: row.id, label: row.label, sections });
  }
  return { categories, items };
}
