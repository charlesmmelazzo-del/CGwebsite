import "server-only";
import type { MenuItem, MenuTab } from "@/types";
import { composeBarTab, photoLookup, scheduleTabs, toastCardItems } from "./compose";
import { bibleItems } from "./bible";
import { buildTree } from "./tree";
import { getBarFeed, getChapters } from "./feed";

/**
 * Everything the /menu page shows right now, from what's saved in the admin:
 *   - coming-soon chapters carry their launch date; a chapter replaced by one that has launched is gone
 *   - "Live from Toast" chapters carry their text menu (prices already removed where hidden)
 *   - "From the Bible" chapters get their cocktail cards from the testament
 *   - every card knows its chapter (printed at the top of its details) and whether it's coming soon
 */
export async function buildMenuPage(allTabs: MenuTab[], allItems: MenuItem[], now: Date = new Date()): Promise<{ tabs: MenuTab[]; items: MenuItem[] }> {
  const tabs = scheduleTabs(allTabs, now);
  const byName = photoLookup(allItems);
  const needFeed = tabs.some((t) => t.kind === "toast");
  const chapterIds = tabs.filter((t) => t.kind === "bible").flatMap((t) => t.live?.chapterIds ?? []);
  const [feed, chapters] = await Promise.all([
    needFeed ? getBarFeed() : Promise.resolve(null),
    chapterIds.length ? getChapters(chapterIds) : Promise.resolve([]),
  ]);

  const shownTabs: MenuTab[] = tabs.map((t) => {
    const out: MenuTab = { ...t };
    // A section with a launch date shows its Toast groups even while they're still hidden (staged) in Toast.
    if (t.kind === "toast" && t.live?.display !== "cards") out.bar = composeBarTab(t.live, feed, byName, { staged: !!t.launchAt });
    delete out.live;
    return out;
  });
  const tabById = new Map(shownTabs.map((t) => [t.id, t]));
  const items: MenuItem[] = [];
  for (const t of tabs) {
    const list = t.kind === "bible" ? bibleItems(t, chapters, (n) => byName(n))
      : t.kind === "toast" && t.live?.display === "cards" ? toastCardItems(t, feed, byName, { staged: !!t.launchAt })
      : t.kind === "cocktails" || !t.kind ? allItems.filter((i) => i.tabId === t.id && i.active) : [];
    const tab = tabById.get(t.id)!;
    const ready = list.map((it) => ({ ...it, chapter: tab.label, comingSoon: tab.comingSoon?.short }));
    // Photo cards only once every cocktail in the section has a photo; until then it's a text menu (no placeholder
    // tiles), and tapping a cocktail still opens its printed-menu details.
    if (ready.length && ready.some((it) => !(it.carouselImageUrl ?? it.imageUrl))) {
      tab.kind = "toast";
      tab.bar = {
        sections: [{ id: `x-${t.id}`, heading: tab.label, note: "", sub: false, items: ready.map((it) => ({
          id: it.id, name: it.title, description: it.ingredients || it.description || "", price: it.price ?? "", out: false, detail: it,
        })) }],
        itemCount: ready.length, collapsed: false, showPrices: true, pricesWithheld: false, updatedAt: null,
      };
      continue;
    }
    items.push(...ready);
  }
  return { tabs: shownTabs, items };
}

/** The /menu page as Toast lays it out (src/lib/barmenu/tree.ts): categories → sections → tabs. */
export async function buildMenuTree(allTabs: MenuTab[], allItems: MenuItem[], now: Date = new Date()) {
  const byName = photoLookup(allItems);
  const rows = allTabs.filter((t) => t.active);
  const chapterIds = rows.flatMap((t) => (t.live?.subs ?? []).flatMap((s) => s.chapterIds));
  const [feed, chapters] = await Promise.all([
    rows.some((t) => t.kind === "toast") ? getBarFeed() : Promise.resolve(null),
    chapterIds.length ? getChapters(chapterIds) : Promise.resolve([]),
  ]);
  return buildTree(rows, feed, chapters, byName, now);
}
