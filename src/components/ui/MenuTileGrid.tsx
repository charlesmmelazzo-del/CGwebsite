"use client";

import { useState, useMemo, useRef } from "react";
import Image from "next/image";
import { Heart } from "lucide-react";
import type { MenuItem, MenuTab } from "@/types";
import clsx from "clsx";
import EnlargedTileOverlay from "./EnlargedTileOverlay";
import MenuDocView, { isDocTab, docHasContent } from "./MenuDocView";

interface Props {
  items: MenuItem[];
  tabs: MenuTab[];
  textColor: string;
  mutedColor: string;
  bgColor: string;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
}

// ─── Tab Bar ──────────────────────────────────────────────────────────────────
function TabBar({
  tabs,
  activeTabId,
  onTabClick,
  textColor,
}: {
  tabs: MenuTab[];
  activeTabId: string;
  onTabClick: (id: string) => void;
  textColor: string;
}) {
  return (
    <div
      className="shrink-0 tab-bar-scroll flex gap-0 px-3 py-0.5 [&>*:first-child]:ml-auto [&>*:last-child]:mr-auto"
      style={{ background: "rgba(0,0,0,0.3)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)" }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          ref={(el) => { if (el && activeTabId === tab.id) el.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); }}
          onClick={() => onTabClick(tab.id)}
          className={clsx(
            "px-3 md:px-4 py-2 text-xs tracking-widest uppercase whitespace-nowrap transition-all duration-200 border-b-2",
            activeTabId === tab.id
              ? "border-[#C97D5A] text-[#C97D5A]"
              : "border-transparent opacity-60 hover:opacity-90"
          )}
          style={{ color: activeTabId === tab.id ? "#C97D5A" : textColor }}
        >
          {tab.label}
          {tab.comingSoon && (
            <span className="ml-1.5 align-top text-[8px] tracking-[0.15em] px-1 py-px rounded-sm" style={{ backgroundColor: "#C97D5A", color: "#fff" }}>SOON</span>
          )}
        </button>
      ))}
    </div>
  );
}

// ─── Coming soon ──────────────────────────────────────────────────────────────
function ComingSoonBanner({ text }: { text: string }) {
  return (
    <p className="text-center -mt-1 mb-3 text-[11px] tracking-[0.25em] uppercase" style={{ color: "#C97D5A" }}>
      Coming Soon · {text}
    </p>
  );
}

// ─── Grid Tile ────────────────────────────────────────────────────────────────
function MenuTile({
  item,
  onClick,
  textColor,
  bgColor,
  isFavorited,
  onToggleFavorite,
}: {
  item: MenuItem;
  onClick: () => void;
  textColor: string;
  bgColor: string;
  isFavorited: boolean;
  onToggleFavorite: () => void;
}) {
  const imgSrc = item.carouselImageUrl ?? item.imageUrl;

  return (
    <button
      onClick={onClick}
      className="group relative w-full overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C97D5A] focus-visible:ring-inset active:scale-[0.97] active:brightness-90 transition-all duration-150"
      style={{ backgroundColor: bgColor }}
    >
      {/* Image area */}
      <div className="relative w-full aspect-square overflow-hidden">
        {imgSrc ? (
          <>
            <Image
              src={imgSrc}
              alt={item.alt ?? item.title}
              fill
              className="object-cover"
              sizes="(max-width: 768px) 50vw, 33vw"
            />
            {/* Hover gradient — desktop only, stronger so text is readable */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-0 md:group-hover:opacity-100 transition-opacity duration-200 pointer-events-none" />
            {/* Hover overlay — title, price, description */}
            <div className="absolute inset-0 hidden md:flex flex-col justify-end p-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
              <h3
                className="text-sm tracking-wider leading-tight line-clamp-2 drop-shadow-lg"
                style={{ fontFamily: "var(--font-display)", color: "#fff" }}
              >
                {item.title}
              </h3>
              {(item.tagLine || item.description) && (
                <p className="text-xs mt-1 leading-snug line-clamp-3 italic drop-shadow-md" style={{ color: "rgba(255,255,255,0.85)" }}>
                  {item.tagLine || item.description}
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
            <span
              className="select-none opacity-20"
              style={{ fontFamily: "var(--font-display)", fontSize: "1.5rem", color: textColor }}
            >
              CG
            </span>
            <span
              className="text-[10px] tracking-wider opacity-30 line-clamp-1 px-2 text-center"
              style={{ fontFamily: "var(--font-display)", color: textColor }}
            >
              {item.title}
            </span>
          </div>
        )}
        {/* Phones: name and tag line on the photo (no hover on a touch screen) */}
        {imgSrc && (
          <div className="md:hidden absolute inset-x-0 bottom-0 p-2.5 pt-8 text-left pointer-events-none" style={{ background: "linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0.35) 60%, transparent)" }}>
            <h3 className="text-[13px] leading-tight tracking-wide line-clamp-2" style={{ fontFamily: "var(--font-display)", color: "#fff" }}>{item.title}</h3>
            {(item.tagLine || item.description) && (
              <p className="text-[10.5px] leading-snug mt-0.5 italic line-clamp-2" style={{ color: "rgba(255,255,255,0.82)" }}>{item.tagLine || item.description}</p>
            )}
          </div>
        )}
        {/* Heart icon — desktop hover only */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          className="absolute top-2 right-2 z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-200 w-8 h-8 rounded-full bg-black/40 items-center justify-center hidden md:flex"
          aria-label={isFavorited ? "Remove from favorites" : "Add to favorites"}
        >
          <Heart
            size={16}
            fill={isFavorited ? "#C97D5A" : "none"}
            stroke={isFavorited ? "#C97D5A" : "#fff"}
            className="drop-shadow-md"
          />
        </button>
      </div>
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function MenuTileGrid({ items, tabs, textColor, mutedColor, bgColor, favorites, onToggleFavorite }: Props) {
  const [enlargedId, setEnlargedId] = useState<string | null>(null);
  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id ?? "");
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Group items by tab — only tabs that have something to show
  const sections = useMemo(
    () =>
      tabs
        .filter((tab) =>
          isDocTab(tab) ? docHasContent(tab) : items.some((i) => i.tabId === tab.id)
        )
        .map((tab) => ({
          tab,
          items: items.filter((i) => i.tabId === tab.id).sort((a, b) => a.order - b.order),
        })),
    [tabs, items]
  );

  const enlargedItem = enlargedId ? (items.find((i) => i.id === enlargedId) ?? null) : null;

  // Each tab is its own page: picking a tab shows only that section (no long list that runs from highballs into wine).
  const shownId = sections.some((x) => x.tab.id === activeTabId) ? activeTabId : sections[0]?.tab.id ?? "";
  function scrollToSection(tabId: string) {
    setActiveTabId(tabId);
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }

  if (!sections.length) {
    return (
      <div className="flex-1 flex items-center justify-center opacity-40 text-sm tracking-widest uppercase" style={{ color: textColor }}>
        No items yet
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Tab bar — pinned at top, never scrolls */}
      {sections.length > 1 && (
        <TabBar
          tabs={sections.map((s) => s.tab)}
          activeTabId={shownId}
          onTabClick={scrollToSection}
          textColor={textColor}
        />
      )}

      {/* Scrollable grid */}
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-0 pb-8">
          {sections.filter(({ tab }) => tab.id === shownId).map(({ tab, items: tabItems }) => (
            <div key={tab.id}>
              {/* The tab bar already names the page; no repeated heading. */}
              <div id={`section-${tab.id}`} data-label={tab.label} className="h-3" />
              {tab.comingSoon && <ComingSoonBanner text={tab.comingSoon.long} />}
              {isDocTab(tab) ? (
                <div className="mb-8">
                  <MenuDocView tab={tab} textColor={textColor} mutedColor={mutedColor} bgColor={bgColor} layout="spread" />
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-[3px] mb-8">
                  {tabItems.map((item) => (
                    <MenuTile
                      key={item.id}
                      item={item}
                      onClick={() => setEnlargedId(item.id)}
                      textColor={textColor}
                      bgColor={bgColor}
                      isFavorited={favorites.includes(item.id)}
                      onToggleFavorite={() => onToggleFavorite(item.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Enlarged overlay */}
      {enlargedItem && (
        <EnlargedTileOverlay
          item={enlargedItem}
          onClose={() => setEnlargedId(null)}
          textColor={textColor}
          mutedColor={mutedColor}
          bgColor={bgColor}
        />
      )}
    </div>
  );
}
