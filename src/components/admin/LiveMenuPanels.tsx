"use client";

// Website admin (Menu): the panels for sections that build themselves —
//   BibleChapterPanel   cocktail cards from a Bible testament's chapters, for a menu not on Toast yet
//   ToastChapterPanel   a text menu live from Toast (Greatest Hits, Classics, Beer & Wine, Spirits…)
//   ComingSoonPanel     a launch date, and the section it replaces on that day

import { useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Eye, EyeOff, CalendarClock, BookOpen } from "lucide-react";
import type { MenuTab, BarTabConfig } from "@/types";
import ImagePicker from "@/components/ui/ImagePicker";
import type { BibleChapter, BibleTestament } from "@/lib/barmenu/bible";
import { composeBarTab, comingSoonOf, dateOfLaunch, launchAtFromDate, type BarFeed } from "@/lib/barmenu/compose";

const label = "block text-[10px] tracking-widest uppercase text-gray-400 mb-1";
const box = "bg-white border border-gray-200 rounded-sm p-4";
const input = "w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm px-3 py-2 outline-none focus:border-[#C97D5A]/50 rounded-sm";

function useJson<T>(url: string | null, deps: unknown[] = []): { data: T | null; error: string; loading: boolean; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!url) return;
    let off = false;
    setLoading(true);
    setError("");
    fetch(url).then(async (r) => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
      if (!off) setData(j);
    }).catch((e) => { if (!off) setError(e instanceof Error ? e.message : String(e)); }).finally(() => { if (!off) setLoading(false); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, n, ...deps]);
  return { data, error, loading, reload: () => setN((x) => x + 1) };
}

// ── Coming soon ──────────────────────────────────────────────────────────────

export function ComingSoonPanel({ tab, tabs, onChange }: { tab: MenuTab; tabs: MenuTab[]; onChange: (patch: Partial<MenuTab>) => void }) {
  const date = dateOfLaunch(tab.launchAt);
  const cs = comingSoonOf(tab.launchAt);
  const launched = !!tab.launchAt && !cs;
  return (
    <div className={box}>
      <div className="flex items-center gap-2 mb-3">
        <CalendarClock size={14} className="text-[#C97D5A]" />
        <p className="text-xs tracking-widest uppercase text-gray-600">Coming soon</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={label}>Launch day</label>
          <input type="date" value={date} onChange={(e) => onChange({ launchAt: e.target.value ? launchAtFromDate(e.target.value) : undefined })} className={input} />
        </div>
        <div>
          <label className={label}>Replaces on that day</label>
          <select value={tab.replacesTabId ?? ""} onChange={(e) => onChange({ replacesTabId: e.target.value || undefined })} className={input}>
            <option value="">Nothing</option>
            {tabs.filter((t) => t.id !== tab.id).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
      </div>
      <p className="text-xs text-gray-500 mt-3 leading-relaxed">
        {cs ? <>Guests see this section now with a <b>SOON</b> badge and “{cs.long}”. At midnight that day it becomes a regular section{tab.replacesTabId ? <> and <b>{tabs.find((t) => t.id === tab.replacesTabId)?.label ?? "the section it replaces"}</b> disappears</> : null}, with no one touching the website.</>
          : launched ? <>Launched. {tab.replacesTabId ? <><b>{tabs.find((t) => t.id === tab.replacesTabId)?.label ?? "The replaced section"}</b> is hidden from guests.</> : null}</>
          : <>Set a launch day to show this section as a preview before it goes live.</>}
      </p>
    </div>
  );
}

// ── From the Bible ───────────────────────────────────────────────────────────

export function BibleChapterPanel({ tab, onChange, onAddChapters }: {
  tab: MenuTab;
  onChange: (patch: Partial<MenuTab>) => void;
  /** Make one website section for each Bible chapter given (sharing this one's launch day). */
  onAddChapters: (sections: { id: number; name: string }[], testamentId: number) => void;
}) {
  const cfg = tab.live ?? {};
  const set = (patch: Partial<BarTabConfig>) => onChange({ live: { ...cfg, ...patch } });
  const tests = useJson<{ testaments: BibleTestament[] }>("/api/admin/menu/live?testaments=1");
  const testament = tests.data?.testaments.find((t) => t.id === cfg.testamentId);
  const ids = cfg.chapterIds ?? [];
  const chapters = useJson<{ chapters: BibleChapter[] }>(ids.length ? `/api/admin/menu/live?chapters=${ids.join(",")}` : null);
  const hidden = new Set(cfg.hiddenCocktails ?? []);

  const cocktails = useMemo(() => {
    const seen = new Set<number>();
    const list: { c: BibleChapter["cocktails"][number]; chapter: string }[] = [];
    for (const id of ids) for (const ch of chapters.data?.chapters ?? []) if (ch.id === id) for (const c of ch.cocktails) if (!seen.has(c.id)) { seen.add(c.id); list.push({ c, chapter: ch.name }); }
    return list;
  }, [ids, chapters.data]);

  const missing = (c: BibleChapter["cocktails"][number]) => [
    !c.tag_line && "tag line", !c.flavor && "flavor description", !c.ingredients && "ingredients", !c.notable_notes && "notable notes",
    c.price === null && "price", !c.photo && !cfg.photos?.[String(c.id)] && "photo",
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-4">
      <div className={box}>
        <div className="flex items-center gap-2 mb-3">
          <BookOpen size={14} className="text-[#C97D5A]" />
          <p className="text-xs tracking-widest uppercase text-gray-600">From a Bible testament</p>
        </div>
        <p className="text-xs text-gray-500 mb-3 leading-relaxed">
          Use this only for a menu that isn&apos;t in Toast yet. Once it&apos;s staged in Toast, use a Toast section instead: Toast decides what guests see, and the Bible&apos;s words fill in each cocktail.
        </p>
        {tests.loading && <p className="text-xs text-gray-400 flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Reading the Bible…</p>}
        {tests.error && <p className="text-xs text-red-600">{tests.error}</p>}
        {tests.data && (
          <>
            <label className={label}>Testament</label>
            <select value={cfg.testamentId ?? ""} onChange={(e) => set({ testamentId: Number(e.target.value) || undefined, chapterIds: [] })} className={input}>
              <option value="">Choose a testament…</option>
              {tests.data.testaments.map((t) => <option key={t.id} value={t.id}>{t.name}{t.active ? "" : " (inactive)"}</option>)}
            </select>
            {testament && (
              <div className="mt-3">
                <label className={label}>Bible chapters shown here (in this order)</label>
                <div className="space-y-1">
                  {testament.chapters.map((ch) => {
                    const on = ids.includes(ch.id);
                    return (
                      <label key={ch.id} className="flex items-center gap-2 text-sm text-gray-700">
                        <input type="checkbox" className="accent-[#C97D5A]" checked={on}
                          onChange={() => set({ chapterIds: on ? ids.filter((x) => x !== ch.id) : [...ids, ch.id] })} />
                        {ch.name} <span className="text-gray-400 text-xs">({ch.count})</span>
                        {on && ids.length > 1 && <span className="text-[10px] text-gray-400">#{ids.indexOf(ch.id) + 1}</span>}
                      </label>
                    );
                  })}
                </div>
                <button
                  onClick={() => onAddChapters(testament.chapters.filter((c) => !ids.includes(c.id)), testament.id)}
                  className="mt-3 text-[10px] tracking-widest uppercase text-[#C97D5A] hover:underline"
                >
                  + Add the other chapters of {testament.name} as their own sections
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {ids.length > 0 && (
        <div className={box}>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs tracking-widest uppercase text-gray-600">Cocktails ({cocktails.length - hidden.size})</p>
            <button onClick={chapters.reload} className="text-gray-400 hover:text-[#C97D5A]" title="Read the Bible again"><RefreshCw size={13} /></button>
          </div>
          {chapters.loading && <p className="text-xs text-gray-400 flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Reading cocktails…</p>}
          {chapters.error && <p className="text-xs text-red-600">{chapters.error}</p>}
          <div className="space-y-3">
            {cocktails.map(({ c, chapter }) => {
              const gaps = missing(c);
              const off = hidden.has(c.id);
              return (
                <div key={c.id} className={`border border-gray-100 rounded-sm p-3 ${off ? "opacity-50" : ""}`}>
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-800">{c.name} {c.price !== null && <span className="text-[#C97D5A]">[{c.price}]</span>}</p>
                      <p className="text-[11px] text-gray-400">{chapter}</p>
                      {c.tag_line && <p className="text-xs italic text-gray-500 mt-1">{c.tag_line}</p>}
                      {gaps.length > 0 && <p className="text-[11px] text-amber-700 mt-1">Missing: {gaps.join(", ")}</p>}
                    </div>
                    <button
                      onClick={() => set({ hiddenCocktails: off ? (cfg.hiddenCocktails ?? []).filter((x) => x !== c.id) : [...(cfg.hiddenCocktails ?? []), c.id] })}
                      className="text-gray-400 hover:text-gray-700" title={off ? "Show on the website" : "Leave off the website"}
                    >
                      {off ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                  {!off && (
                    <div className="mt-2">
                      <ImagePicker
                        label={c.photo ? "Photo (the Bible has one — pick here only to use a different one)" : "Photo"}
                        value={cfg.photos?.[String(c.id)]}
                        onChange={(url) => {
                          const photos = { ...(cfg.photos ?? {}) };
                          if (url) photos[String(c.id)] = url; else delete photos[String(c.id)];
                          set({ photos });
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Live from Toast ──────────────────────────────────────────────────────────

export function ToastChapterPanel({ tab, onChange }: { tab: MenuTab; onChange: (patch: Partial<MenuTab>) => void }) {
  const cfg = tab.live ?? {};
  const set = (patch: Partial<BarTabConfig>) => onChange({ live: { ...cfg, ...patch } });
  const res = useJson<{ feed: BarFeed | null }>("/api/admin/menu/live?toast=1");
  const feed = res.data?.feed ?? null;
  const sources = cfg.sources ?? [];
  const hiddenS = new Set(cfg.hiddenSections ?? []);
  const preview = useMemo(() => composeBarTab(cfg, feed), [cfg, feed]);
  const usesWithheld = feed ? feed.menus.some((m) => m.prices_withheld && (sources.includes(m.id) || m.sections.some((s) => sources.includes(s.id)))) : false;

  const allWithheld = !!feed && sources.length > 0 && sources.every((id) => feed.menus.some((m) => m.prices_withheld && (m.id === id || m.sections.some((x) => x.id === id))));
  const toggleSource = (id: string) => set({ sources: sources.includes(id) ? sources.filter((x) => x !== id) : [...sources, id] });

  return (
    <div className="space-y-4">
      <div className={box}>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs tracking-widest uppercase text-gray-600">Live from Toast</p>
          <button onClick={res.reload} className="text-gray-400 hover:text-[#C97D5A]" title="Read Toast again"><RefreshCw size={13} /></button>
        </div>
        <p className="text-xs text-gray-500 mb-3 leading-relaxed">
          Pick the Toast menus or groups this section shows. Names, descriptions and prices follow Toast every night; anything hidden in Toast leaves the website on its own (unless this section has a launch day, so a menu staged in Toast can show as coming soon). Picking a whole menu also brings any group added to it later.
        </p>
        {res.loading && <p className="text-xs text-gray-400 flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Reading Toast…</p>}
        {res.error && <p className="text-xs text-red-600">{res.error}</p>}
        {feed && (
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {feed.menus.map((m) => {
              const whole = sources.includes(m.id);
              return (
                <div key={m.id} className="border border-gray-100 rounded-sm p-2">
                  <label className="flex items-center gap-2 text-sm text-gray-800">
                    <input type="checkbox" className="accent-[#C97D5A]" checked={whole} onChange={() => toggleSource(m.id)} />
                    <b className="font-medium">{m.name}</b> <span className="text-gray-400 text-xs">— whole menu</span>
                    {m.prices_withheld && <span className="text-[10px] text-gray-400">(no prices online)</span>}
                  </label>
                  <div className="ml-6 mt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-3">
                    {m.sections.filter((s) => !s.parent).map((s) => (
                      <label key={s.id} className={`flex items-center gap-2 text-xs ${whole ? "text-gray-400" : "text-gray-600"}`}>
                        <input type="checkbox" className="accent-[#C97D5A]" disabled={whole} checked={whole || sources.includes(s.id)} onChange={() => toggleSource(s.id)} />
                        {s.name} <span className="text-gray-400">({s.items.length})</span>
                        {s.hidden && <span className="text-[9px] tracking-widest uppercase text-amber-700">hidden in Toast</span>}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className={box}>
        <p className="text-xs tracking-widest uppercase text-gray-600 mb-3">How it shows</p>
        <div className="space-y-3">
          <div>
            <label className={label}>Show as</label>
            <select value={cfg.display ?? "list"} onChange={(e) => set({ display: e.target.value as BarTabConfig["display"] })} className={input}>
              <option value="list">Text menu (tap a group to open it)</option>
              <option value="cards">Photo cards (name, photo, tag line; tap for the printed-menu details)</option>
            </select>
            {cfg.display === "cards" && <p className="text-[11px] text-gray-500 mt-1">Each cocktail&apos;s tag line, flavor description, ingredients and notable notes come from its page in the Bible; Toast decides what&apos;s on the menu, the order, names and prices.</p>}
          </div>
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" className="accent-[#C97D5A] mt-1" checked={cfg.showPrices !== false} disabled={allWithheld} onChange={(e) => set({ showPrices: e.target.checked })} />
            <span>Show prices{usesWithheld && <span className="block text-[11px] text-gray-500">Spirit prices are never sent to the website, so guests only see them in person.</span>}</span>
          </label>
          {cfg.display !== "cards" && (
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" className="accent-[#C97D5A]" checked={!!cfg.showPhotos} onChange={(e) => set({ showPhotos: e.target.checked })} />
              Show a photo next to items that have one on the site
            </label>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label}>86&apos;d bottles</label>
              <select value={cfg.outOfStock ?? "tag"} onChange={(e) => set({ outOfStock: e.target.value as BarTabConfig["outOfStock"] })} className={input}>
                <option value="tag">Show, marked “Currently out”</option>
                <option value="show">Show as normal</option>
                <option value="hide">Hide</option>
              </select>
            </div>
            <div>
              <label className={label}>Groups start</label>
              <select value={cfg.collapsed === true ? "closed" : cfg.collapsed === false ? "open" : "auto"} onChange={(e) => set({ collapsed: e.target.value === "auto" ? null : e.target.value === "closed" })} className={input}>
                <option value="auto">Closed when long (over 20 items)</option>
                <option value="open">Open</option>
                <option value="closed">Closed (tap to open)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {feed && sources.length > 0 && cfg.display === "cards" && (
        <div className={box}>
          <p className="text-xs tracking-widest uppercase text-gray-600 mb-3">Cocktails</p>
          <div className="space-y-3">
            {feed.menus.flatMap((m) => m.sections.filter((s) => sources.includes(m.id) || sources.includes(s.id) || (s.parent && sources.includes(s.parent))).flatMap((s) => s.items.map((it) => ({ it, s })))).map(({ it, s }) => {
              const c = it.card;
              const gaps = [!c && "no matching cocktail in the Bible", c && !c.tag_line && "tag line", c && !c.flavor && "flavor description", c && !c.ingredients && "ingredients", c && !c.notable_notes && "notable notes", !it.prices.length && "price on Toast", !c?.photo && !cfg.photos?.[it.id] && "photo"].filter(Boolean) as string[];
              return (
                <div key={it.id} className="border border-gray-100 rounded-sm p-3">
                  <p className="text-sm text-gray-800">{it.name} {it.prices[0] && <span className="text-[#C97D5A]">[{it.prices[0].price}]</span>} {it.hidden && <span className="text-[9px] tracking-widest uppercase text-amber-700">hidden in Toast</span>}</p>
                  <p className="text-[11px] text-gray-400">{s.name}</p>
                  {c?.tag_line && <p className="text-xs italic text-gray-500 mt-1">{c.tag_line}</p>}
                  {gaps.length > 0 && <p className="text-[11px] text-amber-700 mt-1">Missing: {gaps.join(", ")}</p>}
                  <div className="mt-2">
                    <ImagePicker
                      label={c?.photo ? "Photo (the Bible has one — pick here only to use a different one)" : "Photo"}
                      value={cfg.photos?.[it.id]}
                      onChange={(url) => {
                        const photos = { ...(cfg.photos ?? {}) };
                        if (url) photos[it.id] = url; else delete photos[it.id];
                        set({ photos });
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {feed && sources.length > 0 && (
        <div className={box}>
          <p className="text-xs tracking-widest uppercase text-gray-600 mb-1">Groups ({preview.itemCount} items shown)</p>
          <p className="text-[11px] text-gray-400 mb-3">Rename a heading for the website only, add a note under it, or hide it. Toast is never changed.</p>
          <div className="space-y-2">
            {feed.menus.flatMap((m) => m.sections.map((s) => ({ s, m }))).filter(({ s, m }) => sources.includes(m.id) || sources.includes(s.id) || (s.parent && sources.includes(s.parent))).map(({ s }) => {
              const off = hiddenS.has(s.id);
              return (
                <div key={s.id} className={`flex items-center gap-2 ${off ? "opacity-50" : ""} ${s.parent ? "ml-4" : ""}`}>
                  <input
                    value={cfg.labels?.[s.id] ?? ""}
                    placeholder={s.name}
                    onChange={(e) => set({ labels: { ...(cfg.labels ?? {}), [s.id]: e.target.value } })}
                    className={`${input} !py-1.5 flex-1`}
                  />
                  <input
                    value={cfg.notes?.[s.id] ?? ""}
                    placeholder="Note (optional)"
                    onChange={(e) => set({ notes: { ...(cfg.notes ?? {}), [s.id]: e.target.value } })}
                    className={`${input} !py-1.5 flex-1 hidden sm:block`}
                  />
                  <button onClick={() => set({ hiddenSections: off ? (cfg.hiddenSections ?? []).filter((x) => x !== s.id) : [...(cfg.hiddenSections ?? []), s.id] })} className="text-gray-400 hover:text-gray-700" title={off ? "Show" : "Hide"}>
                    {off ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Add sections from Toast ──────────────────────────────────────────────────

/**
 * Build menu sections the way Toast is laid out: pick a Toast menu, then either one website section per Toast group
 * (Cocktail Hours: "Refreshing Fall Seasonal Cocktails", "Greatest Hits"… — the menu's own name never shows) or the whole
 * menu as one section with its groups inside (Beer, Wine and Cider; Spirits List).
 */
export function AddFromToast({ onAdd, onClose }: { onAdd: (made: Partial<MenuTab>[]) => void; onClose: () => void }) {
  const res = useJson<{ feed: BarFeed | null }>("/api/admin/menu/live?toast=1");
  const feed = res.data?.feed ?? null;
  const [menuId, setMenuId] = useState("");
  const [mode, setMode] = useState<"groups" | "one">("groups");
  const [display, setDisplay] = useState<"list" | "cards">("list");
  const menu = feed?.menus.find((m) => m.id === menuId);
  const tops = menu ? menu.sections.filter((s) => !s.parent) : [];
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (!menu) return;
    setMode(/cocktail hours|highball/i.test(menu.name) ? "groups" : "one");
    setPicked(menu.sections.filter((s) => !s.parent && !s.hidden).map((s) => s.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuId]);

  function add() {
    if (!menu) return;
    const base = { kind: "toast" as const, active: false };
    const made: Partial<MenuTab>[] = mode === "one"
      ? [{ ...base, label: menu.name, live: { sources: [menu.id], display, showPrices: !menu.prices_withheld } }]
      : tops.filter((s) => picked.includes(s.id)).map((s) => ({ ...base, label: s.name.replace(/\s+cocktails?$/i, "").trim() || s.name, live: { sources: [s.id], display, showPrices: !menu.prices_withheld } }));
    onAdd(made);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-gray-200 shadow-xl w-full max-w-lg p-6 rounded-sm my-8 space-y-4">
        <h2 className="text-lg text-gray-800" style={{ fontFamily: "var(--font-display)" }}>Add sections from Toast</h2>
        {res.loading && <p className="text-xs text-gray-400 flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Reading Toast…</p>}
        {res.error && <p className="text-xs text-red-600">{res.error}</p>}
        {feed && (
          <>
            <div>
              <label className={label}>Toast menu</label>
              <select value={menuId} onChange={(e) => setMenuId(e.target.value)} className={input}>
                <option value="">Choose…</option>
                {feed.menus.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            {menu && (
              <>
                <div className="space-y-1">
                  <label className="flex items-center gap-2 text-sm text-gray-700"><input type="radio" className="accent-[#C97D5A]" checked={mode === "groups"} onChange={() => setMode("groups")} /> One section for each Toast group</label>
                  <label className="flex items-center gap-2 text-sm text-gray-700"><input type="radio" className="accent-[#C97D5A]" checked={mode === "one"} onChange={() => setMode("one")} /> The whole menu as one section, its groups inside</label>
                </div>
                {mode === "groups" && (
                  <div className="space-y-1">
                    {tops.map((s) => (
                      <label key={s.id} className="flex items-center gap-2 text-sm text-gray-700">
                        <input type="checkbox" className="accent-[#C97D5A]" checked={picked.includes(s.id)} onChange={() => setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]))} />
                        {s.name} <span className="text-gray-400 text-xs">({s.items.length})</span>
                        {s.hidden && <span className="text-[9px] tracking-widest uppercase text-amber-700">hidden in Toast</span>}
                      </label>
                    ))}
                  </div>
                )}
                <div>
                  <label className={label}>Show as</label>
                  <select value={display} onChange={(e) => setDisplay(e.target.value as "list" | "cards")} className={input}>
                    <option value="list">Text menu</option>
                    <option value="cards">Photo cards</option>
                  </select>
                </div>
                <p className="text-[11px] text-gray-500">New sections start hidden from guests so you can preview them. Prices start on{menu.prices_withheld ? " — except the spirits list, which never shows prices online" : ""}.</p>
              </>
            )}
          </>
        )}
        <div className="flex gap-2">
          <button onClick={add} disabled={!menu || (mode === "groups" && !picked.length)} className="flex-1 py-2.5 bg-[#C97D5A] text-white text-xs tracking-widest uppercase hover:bg-[#b86d4a] disabled:opacity-50">Add</button>
          <button onClick={onClose} className="px-5 py-2.5 border border-gray-200 text-gray-500 text-xs tracking-widest uppercase">Cancel</button>
        </div>
      </div>
    </div>
  );
}
