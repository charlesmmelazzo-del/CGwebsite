"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { ChevronDown, Search, X } from "lucide-react";
import type { MenuTab, BarItem, MenuItem } from "@/types";
import EnlargedTileOverlay from "./EnlargedTileOverlay";

interface Props {
  tab: MenuTab;
  textColor: string;
  mutedColor: string;
  bgColor?: string;
}

/** Toast descriptions sometimes carry **bold** markers: show them as bold, never as asterisks. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return <>{parts.map((p, i) => (/^\*\*[^*]+\*\*$/.test(p) ? <strong key={i} className="font-semibold">{p.slice(2, -2)}</strong> : p.replace(/\*\*/g, "")))}</>;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** One item: name (and price when shown), its Toast description under it; tap a long description to read all of it. */
function Row({ item, textColor, mutedColor, onDetail }: { item: BarItem; textColor: string; mutedColor: string; onDetail: (m: MenuItem) => void }) {
  const [open, setOpen] = useState(false);
  const long = !item.detail && item.description.length > 110;
  return (
    <li
      className={`flex gap-3 py-3 ${long || item.detail ? "cursor-pointer" : ""}`}
      style={{ borderBottom: `1px solid ${textColor}12` }}
      onClick={item.detail ? () => onDetail(item.detail!) : long ? () => setOpen((o) => !o) : undefined}
    >
      {item.imageUrl && (
        <div className="relative shrink-0 w-14 h-14 rounded-sm overflow-hidden" style={{ backgroundColor: `${textColor}10` }}>
          <Image src={item.imageUrl} alt={item.name} fill className="object-cover" sizes="56px" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <h4 className="text-[0.95rem] leading-snug italic" style={{ color: textColor, opacity: item.out ? 0.6 : 1 }}>
            {item.name}
            {item.out && (
              <span className="not-italic ml-2 align-middle text-[9px] tracking-[0.18em] uppercase px-1.5 py-0.5 rounded-sm" style={{ border: `1px solid ${mutedColor}60`, color: mutedColor }}>
                Currently out
              </span>
            )}
          </h4>
          {item.price && <span className="shrink-0 text-sm tabular-nums" style={{ color: textColor }}>{item.price}</span>}
        </div>
        {item.description && (
          <p className={`text-[0.8rem] leading-snug mt-0.5 ${open || !long ? "" : "line-clamp-2"}`} style={{ color: mutedColor }}>
            <Rich text={item.description} />
          </p>
        )}
        {item.detail?.tagLine && <p className="text-[0.8rem] italic leading-snug mt-0.5" style={{ color: textColor, opacity: 0.7 }}>{item.detail.tagLine}</p>}
      </div>
    </li>
  );
}

/**
 * A "Live from Toast" chapter: a text menu (Greatest Hits, Classics, Beer & Wine, Spirits…), straight from Toast.
 * Sections open and close with a tap; a long list (the spirits) gets a search box.
 */
export default function BarMenuView({ tab, textColor, mutedColor, bgColor = "#3a2a24" }: Props) {
  const bar = tab.bar;
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set(bar && !bar.collapsed ? bar.sections.map((s) => s.id) : []));
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState<MenuItem | null>(null);

  const sections = useMemo(() => {
    if (!bar) return [];
    const k = norm(q.trim());
    if (!k) return bar.sections;
    return bar.sections
      .map((s) => ({ ...s, items: norm(s.heading).includes(k) ? s.items : s.items.filter((it) => norm(`${it.name} ${it.description}`).includes(k)) }))
      .filter((s) => s.items.length);
  }, [bar, q]);

  if (!bar || !bar.sections.length) {
    return (
      <div className="py-16 text-center text-xs tracking-widest uppercase opacity-40" style={{ color: textColor }}>
        Menu coming soon
      </div>
    );
  }
  const searching = q.trim().length > 0;
  const allOpen = sections.every((s) => openIds.has(s.id));
  // Long menus (the spirits list): one group open at a time, so you never wade through several long lists at once.
  const long = bar.itemCount > 30;
  const toggle = (id: string) => {
    setOpenIds((prev) => {
      if (long) return prev.has(id) ? new Set() : new Set([id]);
      const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n;
    });
    if (long) requestAnimationFrame(() => document.getElementById(`grp-${id}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  return (
    <div className="max-w-2xl mx-auto px-4 pb-10" style={{ color: textColor }}>
      <div className="flex items-center gap-3 py-3">
        {bar.itemCount > 30 ? (
          <label className="flex-1 flex items-center gap-2 px-3 py-2 rounded-full" style={{ border: `1px solid ${textColor}25` }}>
            <Search size={14} style={{ color: mutedColor }} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Search ${tab.label.toLowerCase()}`}
              className="flex-1 bg-transparent outline-none text-sm placeholder:opacity-50"
              style={{ color: textColor }}
              aria-label={`Search ${tab.label}`}
            />
            {q && <button onClick={() => setQ("")} aria-label="Clear search"><X size={14} style={{ color: mutedColor }} /></button>}
          </label>
        ) : <div className="flex-1" />}
        {!searching && !long && sections.length > 1 && (
          <button
            onClick={() => setOpenIds(allOpen ? new Set() : new Set(sections.map((s) => s.id)))}
            className="shrink-0 text-[10px] tracking-[0.2em] uppercase opacity-60 hover:opacity-100 transition-opacity"
          >
            {allOpen ? "Close all" : "Open all"}
          </button>
        )}
      </div>

      {/* One group only (Greatest Hits, say): just its items, no heading to tap. */}
      {bar.sections.length === 1 && sections.length === 1 && (
        <div>
          {sections[0].note && <p className="text-xs italic pt-1" style={{ color: mutedColor }}>{sections[0].note}</p>}
          <ul>{sections[0].items.map((it) => <Row key={it.id} item={it} textColor={textColor} mutedColor={mutedColor} onDetail={setDetail} />)}</ul>
        </div>
      )}
      {bar.sections.length > 1 && sections.map((s) => {
        const open = searching || openIds.has(s.id);
        return (
          <section key={s.id} id={`grp-${s.id}`} className={`${s.sub ? "ml-3" : ""} scroll-mt-2`}>
            <button
              onClick={() => toggle(s.id)}
              className={`w-full flex items-center justify-between gap-3 py-3 text-left ${open ? "sticky top-0 z-10" : ""}`}
              style={{ borderBottom: `1px solid ${textColor}${open ? "30" : "18"}`, backgroundColor: open ? bgColor : undefined }}
              aria-expanded={open}
            >
              <span className={`${s.sub ? "text-xs" : "text-sm"} tracking-[0.2em] uppercase`} style={{ fontFamily: "var(--font-display)" }}>
                {s.heading}
              </span>
              <span className="flex items-center gap-2 shrink-0" style={{ color: mutedColor }}>
                <span className="text-[11px] tabular-nums">{s.items.length}</span>
                <ChevronDown size={16} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
              </span>
            </button>
            {open && (
              <div>
                {s.note && <p className="text-xs italic pt-2" style={{ color: mutedColor }}>{s.note}</p>}
                {/* A long group scrolls inside its own box instead of filling the page. */}
                <div
                  className={s.items.length > 12 ? "relative max-h-[55vh] overflow-y-auto overscroll-contain pr-1" : ""}
                  style={s.items.length > 12 ? { maskImage: "linear-gradient(to bottom, black 92%, transparent)", WebkitMaskImage: "linear-gradient(to bottom, black 92%, transparent)" } : undefined}
                >
                  <ul>
                    {s.items.map((it) => <Row key={it.id} item={it} textColor={textColor} mutedColor={mutedColor} onDetail={setDetail} />)}
                  </ul>
                  {s.items.length > 12 && <div className="h-6" />}
                </div>
                {s.items.length > 12 && (
                  <p className="pt-1.5 pb-3 text-center text-[10px] tracking-[0.2em] uppercase" style={{ color: mutedColor }}>
                    Scroll the list · {s.items.length} {s.heading.toLowerCase()}
                  </p>
                )}
              </div>
            )}
          </section>
        );
      })}
      {searching && !sections.length && (
        <p className="py-10 text-center text-sm opacity-50">Nothing matches “{q}”.</p>
      )}
      {detail && <EnlargedTileOverlay item={detail} onClose={() => setDetail(null)} textColor={textColor} mutedColor={mutedColor} bgColor={bgColor} />}
      {bar.pricesWithheld && (
        <p className="pt-6 text-center text-[11px] italic" style={{ color: mutedColor }}>Ask your bartender for pours, pricing and flights.</p>
      )}
    </div>
  );
}
