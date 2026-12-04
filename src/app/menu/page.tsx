import type { Metadata } from "next";
import { getMenuData } from "@/lib/menudata";
import { getPageHeader } from "@/lib/pageheaders";
import { buildMenuPage } from "@/lib/barmenu/page";
import { cookies } from "next/headers";
import { SESSION_COOKIE, getSession } from "@/lib/session";
import MenuPageClient from "./MenuPageClient";

export const metadata: Metadata = {
  title: "Cocktail Menu",
  description:
    "Explore the menu at Common Good Cocktail House in Glen Ellyn, IL — seasonal cocktails, greatest hits, classics, beer, wine and our spirits list.",
  alternates: { canonical: "/menu" },
};

export default async function MenuPage({ searchParams }: { searchParams?: { preview?: string; at?: string } }) {
  const [saved, header] = await Promise.all([
    getMenuData(),
    getPageHeader("menu"),
  ]);
  // Admin preview: /menu?preview=1 also shows chapters switched off (marked PREVIEW), and &at=2026-12-07 shows the menu
  // as guests will see it on that day (coming soon launched, replaced chapters gone). Guests never get either.
  const admin = searchParams?.preview ? await getSession(cookies().get(SESSION_COOKIE)?.value) : null;
  let tabsIn = saved.tabs;
  let now = new Date();
  if (admin) {
    tabsIn = saved.tabs.map((t) => (t.active ? t : { ...t, active: true, label: `${t.label} (preview)` }));
    if (searchParams?.at && /^\d{4}-\d{2}-\d{2}$/.test(searchParams.at)) now = new Date(`${searchParams.at}T18:00:00Z`);
  }
  const { tabs, items } = await buildMenuPage(tabsIn, saved.items, now);
  return <MenuPageClient initialTabs={tabs} initialItems={items} header={header} />;
}
