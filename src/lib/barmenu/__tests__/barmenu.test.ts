// npm run test:menu — Website menus: Toast text chapters, Bible cocktail cards and coming soon.
import assert from "node:assert/strict";
import { composeBarTab, comingSoonOf, launchAtFromDate, dateOfLaunch, sanitizeFeed, scheduleTabs, priceText, photoLookup, toastCardItems } from "../compose";
import { bibleItems, sanitizeChapters } from "../bible";
import { buildTree } from "../tree";
import type { MenuTab } from "@/types";

let checks = 0;
function test(name: string, fn: () => void) { fn(); checks++; console.log(`  ✓ ${name}`); }

const raw = {
  updated_at: "2026-12-04T11:00:00Z", menu_read_at: "2026-12-04T11:00:00Z",
  menus: [
    { id: "m_aaaaaaaaaaaa", name: "Cocktail Hours", prices_withheld: false, ordinal: 0, sections: [
      { id: "s_000000000001", name: "Greatest Hits Cocktails", parent: null, ordinal: 0, items: [
        { id: "i_000000000001", name: "Sipping Scholar", description: "High-Proof Bourbon Blend, 10yr Madeira", prices: [{ label: null, price: 16 }], ordinal: 0,
          card: { cocktail_id: 77, tag_line: "Our opening-menu hit.", flavor: "[Boozy, Nutty]", ingredients: "High-Proof Bourbon Blend, 10yr Madeira, Amaro", notable_notes: "Fall 2018.", photo: "abcd1234" } },
        { id: "i_000000000002", name: "Turning Point Aviation", description: "Roku Gin", prices: [{ label: null, price: 15.5 }], ordinal: 1 },
      ] },
      { id: "s_000000000009", name: "Christmas Refreshing", parent: null, ordinal: 2, hidden: true, items: [
        { id: "i_000000000009", name: "Holiday Doc", description: "Gin, Huckleberry", prices: [{ label: null, price: 15 }], ordinal: 0 },
      ] },
      { id: "s_000000000002", name: "House Classic Cocktails", parent: null, ordinal: 1, items: [
        { id: "i_000000000003", name: "Old Fashioned", description: "", prices: [{ label: null, price: 14 }], ordinal: 0 },
      ] },
    ] },
    { id: "m_bbbbbbbbbbbb", name: "Beer, Wine, and Cider", prices_withheld: false, ordinal: 1, sections: [
      { id: "s_000000000003", name: "Red Wine", parent: null, ordinal: 0, items: [
        { id: "i_000000000004", name: "House Red", description: "Juicy", prices: [{ label: "Glass", price: 12 }, { label: "Bottle", price: 44 }], ordinal: 0 },
      ] },
    ] },
    { id: "m_cccccccccccc", name: "Spirits List", prices_withheld: true, ordinal: 2, sections: [
      { id: "s_000000000004", name: "Bourbon", parent: null, ordinal: 0, items: [
        { id: "i_000000000005", name: "Eagle Rare 10 Year", description: "Toffee", prices: [{ label: null, price: 18 }], ordinal: 0 },
        { id: "i_000000000006", name: "Blanton's", description: "", prices: [], ordinal: 1, out: true },
      ] },
      { id: "s_000000000005", name: "Wheated", parent: "s_000000000004", ordinal: 1, items: [
        { id: "i_000000000007", name: "Weller Special Reserve", description: "", prices: [], ordinal: 0 },
      ] },
    ] },
  ],
};
const feed = sanitizeFeed(raw)!;

console.log("\nToast chapters");
test("a feed that isn't one is refused", () => assert.equal(sanitizeFeed({ nope: 1 }), null));
test("a whole menu brings all its sections in Toast order", () => {
  const t = composeBarTab({ sources: ["m_aaaaaaaaaaaa"] }, feed);
  assert.deepEqual(t.sections.map((s) => s.heading), ["Greatest Hits Cocktails", "House Classic Cocktails"]);
});
test("a group hidden in Toast stays off, unless the section is staged (has a launch day)", () => {
  assert.equal(composeBarTab({ sources: ["s_000000000009"] }, feed).itemCount, 0);
  assert.equal(composeBarTab({ sources: ["s_000000000009"] }, feed, undefined, { staged: true }).itemCount, 1);
});
test("photo cards from Toast: Toast's name, order and price; the Bible's words and photo", () => {
  const items = toastCardItems({ id: "gh", label: "Greatest Hits", order: 0, active: true, kind: "toast", live: { sources: ["s_000000000001"], display: "cards" } }, feed);
  const s0 = items[0];
  assert.equal(s0.title, "Sipping Scholar");
  assert.equal(s0.price, "16");
  assert.equal(s0.tagLine, "Our opening-menu hit.");
  assert.equal(s0.tastingNotes, "[Boozy, Nutty]");
  assert.equal(s0.ingredients, "High-Proof Bourbon Blend, 10yr Madeira, Amaro");
  assert.equal(s0.notableNotes, "Fall 2018.");
  assert.equal(s0.carouselImageUrl, "/api/menu-photo/77?v=abcd1234");
  assert.equal(items[1].ingredients, "Roku Gin", "no Bible match: Toast's description is the ingredients line");
  const off = toastCardItems({ id: "gh", label: "x", order: 0, active: true, kind: "toast", live: { sources: ["s_000000000001"], display: "cards", showPrices: false } }, feed);
  assert.equal(off[0].price, undefined);
});
test("single sections, in the order picked", () => {
  const t = composeBarTab({ sources: ["s_000000000002", "s_000000000001"] }, feed);
  assert.deepEqual(t.sections.map((s) => s.heading), ["House Classic Cocktails", "Greatest Hits Cocktails"]);
});
test("prices show whole dollars, cents when needed, sizes labelled", () => {
  assert.equal(priceText([{ label: null, price: 16 }]), "16");
  assert.equal(priceText([{ label: null, price: 15.5 }]), "15.50");
  const t = composeBarTab({ sources: ["m_bbbbbbbbbbbb"] }, feed);
  assert.equal(t.sections[0].items[0].price, "Glass 12 / Bottle 44");
});
test("prices can be hidden on any chapter", () => {
  const t = composeBarTab({ sources: ["m_bbbbbbbbbbbb"], showPrices: false }, feed);
  assert.equal(t.sections[0].items[0].price, "");
});
test("spirit prices never show, even if the Bible sent one and the chapter says show prices", () => {
  const t = composeBarTab({ sources: ["m_cccccccccccc"], showPrices: true }, feed);
  assert.ok(t.sections.every((s) => s.items.every((i) => i.price === "")));
  assert.ok(!JSON.stringify(t).includes("18"));
  assert.equal(t.pricesWithheld, true);
});
test("86'd bottles: tagged by default, shown plain, or hidden", () => {
  const tag = composeBarTab({ sources: ["m_cccccccccccc"] }, feed);
  assert.equal(tag.sections[0].items.find((i) => i.name === "Blanton's")!.out, true);
  const plain = composeBarTab({ sources: ["m_cccccccccccc"], outOfStock: "show" }, feed);
  assert.equal(plain.sections[0].items.find((i) => i.name === "Blanton's")!.out, false);
  const hide = composeBarTab({ sources: ["m_cccccccccccc"], outOfStock: "hide" }, feed);
  assert.ok(!hide.sections[0].items.some((i) => i.name === "Blanton's"));
});
test("a picked section brings its subsections; hiding a section hides its subsections", () => {
  const t = composeBarTab({ sources: ["s_000000000004"] }, feed);
  assert.deepEqual(t.sections.map((s) => [s.heading, s.sub]), [["Bourbon", false], ["Wheated", true]]);
  const h = composeBarTab({ sources: ["m_cccccccccccc"], hiddenSections: ["s_000000000004"] }, feed);
  assert.equal(h.sections.length, 0);
});
test("rename, note, hidden item", () => {
  const t = composeBarTab({ sources: ["s_000000000001"], labels: { s_000000000001: "Greatest Hits" }, notes: { s_000000000001: "Our favorites" }, hiddenItems: ["i_000000000002"] }, feed);
  assert.equal(t.sections[0].heading, "Greatest Hits");
  assert.equal(t.sections[0].note, "Our favorites");
  assert.deepEqual(t.sections[0].items.map((i) => i.name), ["Sipping Scholar"]);
});
test("sections start closed when long, open when short, unless set", () => {
  assert.equal(composeBarTab({ sources: ["m_aaaaaaaaaaaa"] }, feed).collapsed, false);
  assert.equal(composeBarTab({ sources: ["m_aaaaaaaaaaaa"], collapsed: true }, feed).collapsed, true);
});
test("photos by name when asked", () => {
  const photos = photoLookup([{ title: "Sipping  Scholar!", carouselImageUrl: "https://x.supabase.co/a.jpg" }]);
  const t = composeBarTab({ sources: ["s_000000000001"], showPhotos: true }, feed, photos);
  assert.equal(t.sections[0].items[0].imageUrl, "https://x.supabase.co/a.jpg");
  assert.equal(composeBarTab({ sources: ["s_000000000001"] }, feed, photos).sections[0].items[0].imageUrl, undefined);
});
test("no feed: an empty chapter, never a crash", () => assert.equal(composeBarTab({ sources: ["m_aaaaaaaaaaaa"] }, null).itemCount, 0));

console.log("\nComing soon");
const FRI = new Date("2026-12-04T21:00:00Z"); // Fri Dec 4, 3 PM in Chicago
test("a launch day becomes midnight that day in bar time", () => {
  assert.equal(launchAtFromDate("2026-12-07"), "2026-12-07T06:00:00.000Z");
  assert.equal(launchAtFromDate("2026-07-04"), "2026-07-04T05:00:00.000Z");
  assert.equal(dateOfLaunch("2026-12-07T06:00:00.000Z"), "2026-12-07");
});
test("reads 'Coming Monday' within the week, the date beyond, tomorrow as tomorrow", () => {
  assert.equal(comingSoonOf("2026-12-07T06:00:00.000Z", FRI)!.short, "Coming Monday");
  assert.equal(comingSoonOf("2026-12-07T06:00:00.000Z", FRI)!.long, "Arriving Monday, December 7");
  assert.equal(comingSoonOf("2026-12-05T06:00:00.000Z", FRI)!.short, "Coming Tomorrow");
  assert.equal(comingSoonOf("2026-12-22T06:00:00.000Z", FRI)!.short, "Coming Dec 22");
  assert.equal(comingSoonOf("2026-12-01T06:00:00.000Z", FRI), undefined);
});
const T = (id: string, order: number, extra: Partial<MenuTab> = {}): MenuTab => ({ id, label: id, order, active: true, kind: "cocktails", ...extra });
const tabs = [T("fall", 0), T("xmas", 1, { launchAt: "2026-12-07T06:00:00.000Z", replacesTabId: "fall" }), T("hits", 2, { kind: "toast" }), T("off", 3, { active: false })];
test("before launch: both show, the new one marked coming soon", () => {
  const s = scheduleTabs(tabs, FRI);
  assert.deepEqual(s.map((t) => t.id), ["fall", "xmas", "hits"]);
  assert.equal(s[1].comingSoon!.short, "Coming Monday");
  assert.equal(s[0].comingSoon, undefined);
});
test("on launch day: the new one is a regular chapter and the old one is gone", () => {
  const s = scheduleTabs(tabs, new Date("2026-12-07T06:00:01Z"));
  assert.deepEqual(s.map((t) => t.id), ["xmas", "hits"]);
  assert.equal(s[0].comingSoon, undefined);
});

console.log("\nBible chapters");
const chapters = sanitizeChapters({ chapters: [
  { id: 5, name: "Refreshing", testament_id: 12, testament_name: "Christmas Menu", cocktails: [
    { id: 101, name: "Pear Thee Well", tag_line: "Our annual holiday mix.", flavor: "[Pear-Forward, Bright]", ingredients: "Bourbon, Pear", notable_notes: "Story.", price: 15, photo: { v: "abcd1234" } },
    { id: 102, name: "Holiday Doc", tag_line: "Huckleberries!", flavor: "", ingredients: "Gin", notable_notes: "", price: null, photo: null },
  ] },
  { id: 6, name: "Milk Punches", testament_id: 12, testament_name: "Christmas Menu", cocktails: [
    { id: 101, name: "Pear Thee Well", tag_line: "", flavor: "", ingredients: "", notable_notes: "", price: 15, photo: null },
    { id: 103, name: "Après Arteaga", tag_line: "Lounging…", flavor: "", ingredients: "Rum", notable_notes: "", price: 17, photo: null },
  ] },
] })!;
const bt = T("xr", 0, { kind: "bible", live: { chapterIds: [5, 6], photos: { "102": "https://x.supabase.co/doc.jpg" } } });
test("cards carry every printed-menu field, price from the Bible feed", () => {
  const items = bibleItems(bt, chapters);
  const pear = items[0];
  assert.equal(pear.title, "Pear Thee Well");
  assert.equal(pear.tagLine, "Our annual holiday mix.");
  assert.equal(pear.tastingNotes, "[Pear-Forward, Bright]");
  assert.equal(pear.ingredients, "Bourbon, Pear");
  assert.equal(pear.notableNotes, "Story.");
  assert.equal(pear.price, "15");
});
test("chapters merge in order; a cocktail in two chapters shows once", () => {
  assert.deepEqual(bibleItems(bt, chapters).map((i) => i.title), ["Pear Thee Well", "Holiday Doc", "Après Arteaga"]);
});
test("photo: the admin's pick, else the Bible's, else one on the site with the same name", () => {
  const items = bibleItems(bt, chapters, (n) => (n === "Après Arteaga" ? "https://x.supabase.co/apres.jpg" : undefined));
  assert.equal(items[0].carouselImageUrl, "/api/menu-photo/101?v=abcd1234");
  assert.equal(items[1].carouselImageUrl, "https://x.supabase.co/doc.jpg");
  assert.equal(items[2].carouselImageUrl, "https://x.supabase.co/apres.jpg");
});
test("a cocktail left off stays off", () => {
  const items = bibleItems({ ...bt, live: { ...bt.live, hiddenCocktails: [102] } }, chapters);
  assert.ok(!items.some((i) => i.title === "Holiday Doc"));
});

test("pick: exactly these cocktails, in this order", () => {
  const items = bibleItems({ ...bt, live: { ...bt.live, pick: [103, 101] } }, chapters);
  assert.deepEqual(items.map((i) => i.title), ["Après Arteaga", "Pear Thee Well"]);
});


console.log("\nToast's layout on the website");
const treeFeed = sanitizeFeed({ updated_at: null, menu_read_at: null, menus: [
  { id: "m_aaaaaaaaaaaa", name: "Cocktails", prices_withheld: false, ordinal: 0, sections: [
    { id: "s_0000000000a1", name: "Home For The Holidays", parent: null, ordinal: 0, items: [{ id: "i_0000000000a1", name: "Leaf Pile Lounger", description: "Gin", prices: [{ label: null, price: 15 }], ordinal: 0 }] },
    { id: "s_0000000000a2", name: "Fall Seasonal Menu", parent: null, ordinal: 1, items: [] },
    { id: "s_0000000000a3", name: "Refreshing", parent: "s_0000000000a2", ordinal: 2, items: [{ id: "i_0000000000a3", name: "Morel Support", description: "Pear", prices: [{ label: null, price: 15 }], ordinal: 0, card: { cocktail_id: 9, tag_line: "Grounded.", flavor: "", ingredients: "Pear Brandy", notable_notes: "", photo: "abcd1234" } }] },
    { id: "s_0000000000a4", name: "Slow Sipping", parent: "s_0000000000a2", ordinal: 3, items: [{ id: "i_0000000000a4", name: "Basic Instinct", description: "Mezcal", prices: [{ label: null, price: 15 }], ordinal: 0 }] },
    { id: "s_0000000000a5", name: "Greatest Hits Cocktails", parent: null, ordinal: 4, items: [{ id: "i_0000000000a5", name: "Sipping Scholar", description: "Bourbon", prices: [{ label: null, price: 16 }], ordinal: 0 }] },
  ] },
  { id: "m_cccccccccccc", name: "Spirits List", prices_withheld: true, ordinal: 1, sections: [
    { id: "s_0000000000c1", name: "Bourbon", parent: null, ordinal: 0, items: [{ id: "i_0000000000c1", name: "Eagle Rare", description: "", prices: [], ordinal: 0 }] },
    { id: "s_0000000000c2", name: "Rye", parent: null, ordinal: 1, items: [{ id: "i_0000000000c2", name: "Rittenhouse", description: "", prices: [], ordinal: 0 }] },
  ] },
] })!;
const rowsT: MenuTab[] = [
  { id: "cat", label: "Cocktails", order: 0, active: true, kind: "toast", live: { sources: ["m_aaaaaaaaaaaa"] } },
  { id: "sp", label: "Spirits", order: 1, active: true, kind: "toast", live: { sources: ["m_cccccccccccc"], onePage: true, showPrices: false } },
  { id: "peek", label: "Christmas Menu", order: 2, active: true, kind: "bible", launchAt: "2026-12-07T06:00:00.000Z", live: { parentId: "cat", replacesName: "Fall Seasonal", subs: [{ label: "Refreshing", chapterIds: [5, 6], pick: [101, 103] }] } },
];
test("Toast menus are the categories; groups are sections; subgroups are tabs inside", () => {
  const { categories } = buildTree(rowsT, treeFeed, chapters, () => undefined, FRI);
  assert.deepEqual(categories.map((c) => c.label), ["Cocktails", "Spirits"]);
  const c = categories[0];
  assert.deepEqual(c.sections.map((s) => s.label), ["Home For The Holidays", "Fall Seasonal Menu", "Greatest Hits", "Christmas Menu"]);
  assert.deepEqual(c.sections[1].tabs.map((t) => t.label), ["Refreshing", "Slow Sipping"]);
});
test("a tab is photo cards only when every cocktail has a photo; otherwise text with tap-for-details", () => {
  const { categories, items } = buildTree(rowsT, treeFeed, chapters, () => undefined, FRI);
  const fall = categories[0].sections[1];
  assert.equal(fall.tabs[0].kind, "cocktails");
  assert.ok(items.some((i) => i.title === "Morel Support"));
  assert.equal(fall.tabs[1].kind, "toast");
  assert.equal(fall.tabs[1].bar!.sections[0].items[0].name, "Basic Instinct");
});
test("spirits: one page, every group inside, no prices", () => {
  const { categories } = buildTree(rowsT, treeFeed, chapters, () => undefined, FRI);
  const sp = categories[1];
  assert.equal(sp.sections.length, 1);
  assert.deepEqual(sp.sections[0].tabs[0].bar!.sections.map((s) => s.heading), ["Bourbon", "Rye"]);
  assert.ok(sp.sections[0].tabs[0].bar!.sections.every((s) => s.items.every((i) => i.price === "")));
});
test("sneak peek: SOON before launch; on launch day it takes the Fall Seasonal Menu's place", () => {
  const before = buildTree(rowsT, treeFeed, chapters, () => undefined, FRI).categories[0];
  assert.equal(before.sections[3].comingSoon!.short, "Coming Monday");
  const after = buildTree(rowsT, treeFeed, chapters, () => undefined, new Date("2026-12-07T12:00:00Z")).categories[0];
  assert.deepEqual(after.sections.map((s) => s.label), ["Home For The Holidays", "Christmas Menu", "Greatest Hits"]);
  assert.equal(after.sections[1].comingSoon, undefined);
});

test("groupAs: old top-level groups shown as one section with a tab each; missing ones skipped", () => {
  const rows2: MenuTab[] = [{ id: "cat", label: "Cocktails", order: 0, active: true, kind: "toast", live: { sources: ["m_aaaaaaaaaaaa"], groupAs: [{ label: "Fall Seasonal Menu", ids: ["s_0000000000a1", "s_0000000000a5", "s_0000000000zz"] }], labels: { s_0000000000a5: "Greatest" } } }];
  const c = buildTree(rows2, treeFeed, chapters, () => undefined, FRI).categories[0];
  assert.equal(c.sections[0].label, "Fall Seasonal Menu");
  assert.deepEqual(c.sections[0].tabs.map((t) => t.label), ["Home For The Holidays", "Greatest"]);
});

test("a subgroup whose parent is missing still shows", () => {
  const f = sanitizeFeed({ updated_at: null, menu_read_at: null, menus: [{ id: "m_aaaaaaaaaaaa", name: "Cocktails", prices_withheld: false, ordinal: 0, sections: [
    { id: "s_0000000000b3", name: "Refreshing", parent: "s_0000000000b2", ordinal: 0, items: [{ id: "i_0000000000b3", name: "Morel Support", description: "", prices: [{ label: null, price: 15 }], ordinal: 0 }] }] }] })!;
  const c = buildTree([{ id: "cat", label: "Cocktails", order: 0, active: true, kind: "toast", live: { sources: ["m_aaaaaaaaaaaa"] } }], f, [], () => undefined, FRI).categories[0];
  assert.deepEqual(c.sections.map((x) => x.label), ["Refreshing"]);
});

test("sneak peek staged in Toast (hidden there) shows from Toast until launch; once visible on Toast it steps aside", () => {
  const mk = (hidden: boolean) => sanitizeFeed({ updated_at: null, menu_read_at: null, menus: [{ id: "m_aaaaaaaaaaaa", name: "Cocktails", prices_withheld: false, ordinal: 0, sections: [
    { id: "s_0000000000d1", name: "Greatest Hits", parent: null, ordinal: 0, items: [{ id: "i_0000000000d1", name: "Sipping Scholar", description: "", prices: [{ label: null, price: 16 }], ordinal: 0 }] },
    { id: "s_0000000000d2", name: "Christmas Menu", parent: null, ordinal: 1, hidden, items: [] },
    { id: "s_0000000000d3", name: "Refreshing", parent: "s_0000000000d2", ordinal: 2, hidden, items: [{ id: "i_0000000000d3", name: "Holiday Doc", description: "Gin", prices: [{ label: null, price: 15 }], ordinal: 0, hidden }] },
    { id: "s_0000000000d4", name: "Fall Favorites", parent: "s_0000000000d2", ordinal: 3, hidden, items: [{ id: "i_0000000000d4", name: "Basic Instinct", description: "Mezcal", prices: [{ label: null, price: 15 }], ordinal: 0 }] },
  ] }] })!;
  const rows3: MenuTab[] = [
    { id: "cat", label: "Cocktails", order: 0, active: true, kind: "toast", live: { sources: ["m_aaaaaaaaaaaa"] } },
    { id: "peek", label: "Christmas Menu", order: 1, active: true, kind: "bible", launchAt: "2026-12-07T06:00:00.000Z", live: { parentId: "cat", toastName: "Christmas", subs: [{ label: "Refreshing", chapterIds: [5], pick: [101] }] } },
  ];
  const staged = buildTree(rows3, mk(true), chapters, () => undefined, FRI).categories[0];
  assert.deepEqual(staged.sections.map((x) => x.label), ["Greatest Hits", "Christmas Menu"]);
  assert.deepEqual(staged.sections[1].tabs.map((t) => t.label), ["Refreshing", "Fall Favorites"]);
  assert.equal(staged.sections[1].comingSoon!.short, "Coming Monday");
  assert.equal(staged.sections[1].tabs[0].bar!.sections[0].items[0].name, "Holiday Doc");
  const live = buildTree(rows3, mk(false), chapters, () => undefined, new Date("2026-12-07T12:00:00Z")).categories[0];
  assert.deepEqual(live.sections.map((x) => x.label), ["Greatest Hits", "Christmas Menu"]);
  assert.equal(live.sections[1].comingSoon, undefined);
  assert.equal(live.sections[1].id, "cat-s_0000000000d2", "the regular Toast group, not the sneak peek");
});

console.log(`\n${checks} checks passed`);
