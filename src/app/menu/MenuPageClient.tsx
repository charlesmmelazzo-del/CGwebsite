"use client";

import { useState, useEffect } from "react";
import { Heart } from "lucide-react";
import PageThemeWrapper from "@/components/layout/PageThemeWrapper";
import MenuTileGrid from "@/components/ui/MenuTileGrid";
import MenuMobileSwipe from "@/components/ui/MenuMobileSwipe";
import MenuListView from "@/components/ui/MenuListView";
import FavoritesPanel from "@/components/ui/FavoritesPanel";
import { getFavorites, toggleFavorite, setFavorites } from "@/lib/favorites";
import type { MenuCategory, MenuItem, PageHeaderData } from "@/types";
import clsx from "clsx";
import { resolveTheme } from "@/lib/themes";
import type { ThemeName } from "@/lib/themes";

interface Props {
  categories: MenuCategory[];
  initialItems: MenuItem[];
  header: PageHeaderData;
}

/** A row of tabs (main categories or a category's sections). */
function LevelBar({ options, activeId, onPick, textColor, big }: { options: { id: string; label: string; soon?: boolean }[]; activeId: string; onPick: (id: string) => void; textColor: string; big?: boolean }) {
  return (
    <div className={clsx("tab-bar-scroll flex gap-0 px-3 [&>*:first-child]:ml-auto [&>*:last-child]:mr-auto", big ? "py-1" : "py-0.5")}>
      {options.map((o) => (
        <button
          key={o.id}
          ref={(el) => { if (el && activeId === o.id) el.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); }}
          onClick={() => onPick(o.id)}
          className={clsx(
            "whitespace-nowrap uppercase transition-all duration-200 border-b-2",
            big ? "px-3 md:px-5 py-1.5 tracking-[0.18em] text-[13px] md:text-base" : "px-3 py-2 text-[11px] tracking-widest",
            activeId === o.id ? "border-[#C97D5A]" : "border-transparent opacity-60 hover:opacity-90"
          )}
          style={{ color: activeId === o.id ? "#C97D5A" : textColor, fontFamily: big ? "var(--font-display)" : undefined }}
        >
          {o.label}
          {o.soon && <span className="ml-1.5 align-top text-[8px] tracking-[0.15em] px-1 py-px rounded-sm" style={{ backgroundColor: "#C97D5A", color: "#fff" }}>SOON</span>}
        </button>
      ))}
    </div>
  );
}

export default function MenuPageClient({ categories, initialItems, header }: Props) {
  const themeName: ThemeName = header.theme ?? "terracotta";
  const theme = resolveTheme(header);

  const [catId, setCatId] = useState(categories[0]?.id ?? "");
  const cat = categories.find((c) => c.id === catId) ?? categories[0];
  const [secByCat, setSecByCat] = useState<Record<string, string>>({});
  const section = cat ? cat.sections.find((s) => s.id === secByCat[cat.id]) ?? cat.sections[0] : undefined;
  const activeTabs = section ? section.tabs : [];
  const tabIds = new Set(activeTabs.map((t) => t.id));
  const activeItems = initialItems.filter((item) => item.active && tabIds.has(item.tabId));
  const allItems = initialItems.filter((item) => item.active);

  const [favorites, setFavoritesState] = useState<string[]>([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [mobileViewMode, setMobileViewMode] = useState<"swipe" | "list">("swipe");

  useEffect(() => {
    setFavoritesState(getFavorites());
  }, []);

  function handleToggleFavorite(id: string) {
    setFavoritesState(toggleFavorite(id));
  }

  function handleClearFavorites() {
    setFavorites([]);
    setFavoritesState([]);
  }

  return (
    <PageThemeWrapper fixedTheme={themeName} customBg={header.customBg} customText={header.customText} customMuted={header.customMuted} showIllustration bgImageUrl={header.bgImageUrl}>
      {/*
        h-screen + overflow-hidden = viewport-locked layout.
        pt-[52px]/pt-[72px] clears the fixed nav bar.
        The grid inside fills the remaining height and scrolls internally.
      */}
      <div
        className="menu-viewport overflow-hidden flex flex-col"
        style={{ color: theme.text }}
      >
        {/* Main categories (Toast's menus): Cocktails · Highballs & Free Spirited · Beer, Wine & Cider · Spirits */}
        <header className="shrink-0 text-center pt-3 md:pt-5 pb-1">
          {categories.length > 1 ? (
            <LevelBar big options={categories.map((c) => ({ id: c.id, label: c.label }))} activeId={cat?.id ?? ""} onPick={setCatId} textColor={theme.text} />
          ) : header.title ? (
            <h1 className="tracking-widest uppercase mb-1" style={{ fontFamily: "var(--font-display)", color: theme.text, fontSize: `clamp(1.5rem, 5vw, ${header.titleSize}px)` }}>
              {cat?.label ?? header.title}
            </h1>
          ) : null}
          {cat && cat.sections.length > 1 && (
            <div className="mt-1" style={{ background: "rgba(0,0,0,0.18)" }}>
              <LevelBar
                options={cat.sections.map((s) => ({ id: s.id, label: s.label, soon: !!s.comingSoon }))}
                activeId={section?.id ?? ""}
                onPick={(id) => setSecByCat((p) => ({ ...p, [cat.id]: id }))}
                textColor={theme.text}
              />
            </div>
          )}
          {section?.comingSoon && (
            <p className="pt-1 text-[11px] tracking-[0.25em] uppercase" style={{ color: "#C97D5A" }}>Sneak peek · {section.comingSoon.long}</p>
          )}
        </header>

        {/* Content area — fills remaining height */}
        <div className="flex-1 min-h-0">
          {/* Desktop grid — hidden on mobile */}
          <div className="hidden md:block h-full">
            <MenuTileGrid
              key={section?.id}
              items={activeItems}
              tabs={activeTabs}
              textColor={theme.text}
              mutedColor={theme.muted}
              bgColor={theme.bg}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
            />
          </div>

          {/* Mobile swipe/list — hidden on desktop */}
          <div className="md:hidden h-full">
            {mobileViewMode === "swipe" ? (
              <MenuMobileSwipe
                key={section?.id}
                items={activeItems}
                tabs={activeTabs}
                textColor={theme.text}
                mutedColor={theme.muted}
                bgColor={theme.bg}
                favorites={favorites}
                onToggleFavorite={handleToggleFavorite}
                onOpenFavorites={() => setShowFavorites(true)}
                onToggleListView={() => setMobileViewMode("list")}
              />
            ) : (
              <MenuListView
                key={section?.id}
                items={activeItems}
                tabs={activeTabs}
                textColor={theme.text}
                mutedColor={theme.muted}
                bgColor={theme.bg}
                favorites={favorites}
                onToggleFavorite={handleToggleFavorite}
                onOpenFavorites={() => setShowFavorites(true)}
                onToggleSwipeView={() => setMobileViewMode("swipe")}
              />
            )}
          </div>
        </div>
      </div>

      {/* Desktop floating favorites button */}
      {favorites.length > 0 && (
        <button
          onClick={() => setShowFavorites(true)}
          className="fixed bottom-6 right-6 z-40 hidden md:flex items-center gap-2 px-4 py-2.5 rounded-full shadow-lg transition-transform hover:scale-105"
          style={{ backgroundColor: "#C97D5A", color: "#fff" }}
        >
          <Heart size={16} fill="#fff" />
          <span className="text-sm tracking-wider">
            {favorites.length} {favorites.length === 1 ? "Favorite" : "Favorites"}
          </span>
        </button>
      )}

      {/* Favorites panel */}
      {showFavorites && (
        <FavoritesPanel
          allItems={allItems}
          favorites={favorites}
          onToggleFavorite={handleToggleFavorite}
          onClearAll={handleClearFavorites}
          onClose={() => setShowFavorites(false)}
          textColor={theme.text}
          mutedColor={theme.muted}
          bgColor={theme.bg}
        />
      )}
    </PageThemeWrapper>
  );
}
