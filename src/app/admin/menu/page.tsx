"use client";

import { useState, useEffect } from "react";
import { Plus, Trash2, Save, GripVertical, Loader2, FileText, Martini, BookOpen, Radio } from "lucide-react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { MenuTab, MenuItem } from "@/types";
import ColorPicker from "@/components/ui/ColorPicker";
import ImagePicker from "@/components/ui/ImagePicker";
import PdfTabPanel from "@/components/admin/PdfTabPanel";
import { BibleChapterPanel, ToastChapterPanel, ComingSoonPanel, AddFromToast } from "@/components/admin/LiveMenuPanels";
import clsx from "clsx";

function newId() { return `m-${Date.now()}-${Math.random().toString(36).slice(2)}`; }

// This component is used by the menu admin page
function MenuAdminPanel({
  pageLabel,
  apiPath,
}: {
  pageLabel: string;
  apiPath: string;  // e.g. "/api/admin/menu"
}) {
  const [tabs, setTabs] = useState<MenuTab[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeTabId, setActiveTabId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [editingItem, setEditingItem] = useState<Partial<MenuItem> | null>(null);
  const [addingFromToast, setAddingFromToast] = useState(false);

  const sensors = useSensors(useSensor(PointerSensor));

  // Load data from Supabase on mount
  useEffect(() => {
    fetch(apiPath)
      .then((r) => r.json())
      .then((d) => {
        const loadedTabs: MenuTab[] = d.tabs ?? [];
        const loadedItems: MenuItem[] = d.items ?? [];
        setTabs(loadedTabs);
        setItems(loadedItems);
        if (loadedTabs.length) setActiveTabId(loadedTabs[0].id);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [apiPath]);

  function handleTabDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setTabs((prev) => {
      const oi = prev.findIndex((t) => t.id === active.id);
      const ni = prev.findIndex((t) => t.id === over.id);
      return arrayMove(prev, oi, ni).map((t, i) => ({ ...t, order: i }));
    });
  }

  function handleItemDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setItems((prev) => {
      const tabItems = prev.filter((i) => i.tabId === activeTabId);
      const oi = tabItems.findIndex((i) => i.id === active.id);
      const ni = tabItems.findIndex((i) => i.id === over.id);
      const reordered = arrayMove(tabItems, oi, ni).map((item, i) => ({ ...item, order: i }));
      return [...prev.filter((i) => i.tabId !== activeTabId), ...reordered];
    });
  }

  function addTab(kind: NonNullable<MenuTab["kind"]>) {
    const names: Record<string, string> = { pdf: "New PDF Section", bible: "New Section", toast: "New Toast Section", cocktails: "New Section" };
    const newTab: MenuTab = {
      id: newId(),
      label: names[kind] ?? "New Section",
      order: tabs.length,
      active: kind === "cocktails" || kind === "pdf",
      kind,
      ...(kind === "bible" || kind === "toast" ? { live: {} } : {}),
    };
    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  }

  function addTabs(made: Partial<MenuTab>[]) {
    if (!made.length) return;
    const fresh = made.map((m) => ({ id: newId(), label: "New Section", order: 0, active: false, ...m }) as MenuTab);
    setTabs((prev) => [...prev, ...fresh].map((t, i) => ({ ...t, order: i })));
    setActiveTabId(fresh[0].id);
  }

  /** One website chapter for each Bible chapter, right after `after`, sharing its testament and launch day. */
  function addBibleChapters(after: MenuTab, chapters: { id: number; name: string }[], testamentId: number) {
    if (!chapters.length) return;
    setTabs((prev) => {
      const i = prev.findIndex((t) => t.id === after.id);
      const made: MenuTab[] = chapters.map((c) => ({
        id: newId(), label: c.name.toUpperCase(), order: 0, active: after.active, kind: "bible",
        launchAt: after.launchAt, live: { testamentId, chapterIds: [c.id] },
      }));
      const next = [...prev.slice(0, i + 1), ...made, ...prev.slice(i + 1)];
      return next.map((t, k) => ({ ...t, order: k }));
    });
  }

  function updateTabLabel(id: string, label: string) {
    setTabs((prev) => prev.map((t) => t.id === id ? { ...t, label } : t));
  }

  function updateTab(id: string, patch: Partial<MenuTab>) {
    setTabs((prev) => prev.map((t) => t.id === id ? { ...t, ...patch } : t));
  }

  function removeTab(id: string) {
    const tab = tabs.find((t) => t.id === id);
    if (tab && !confirm(`Remove the "${tab.label}" section from the website?${tab.kind === "pdf" && tab.pdfPages?.length ? " Its PDF goes too." : ""} (Nothing changes in the Bible or Toast.)`)) return;
    setTabs((prev) => prev.filter((t) => t.id !== id));
    setItems((prev) => prev.filter((i) => i.tabId !== id));
    if (activeTabId === id) setActiveTabId(tabs.find((t) => t.id !== id)?.id ?? "");
  }

  function openNewItem() {
    setEditingItem({
      tabId: activeTabId,
      title: "",
      description: "",
      price: "",
      carouselImageUrl: "",
      menuPageImageUrl: "",
      alt: "",
      tagLine: "",
      ingredients: "",
      tastingNotes: "",
      notableNotes: "",
      active: true,
      order: 0,
    });
  }

  function openEditItem(item: MenuItem) {
    setEditingItem({ ...item });
  }

  function saveItem() {
    if (!editingItem?.title) return;
    const isNew = !editingItem.id;
    const item: MenuItem = {
      id: editingItem.id ?? newId(),
      tabId: editingItem.tabId ?? activeTabId,
      title: editingItem.title!,
      description: editingItem.description,
      price: editingItem.price,
      carouselImageUrl: editingItem.carouselImageUrl || undefined,
      menuPageImageUrl: editingItem.menuPageImageUrl || undefined,
      alt: editingItem.alt || undefined,
      tagLine: editingItem.tagLine || undefined,
      ingredients: editingItem.ingredients || undefined,
      tastingNotes: editingItem.tastingNotes || undefined,
      notableNotes: editingItem.notableNotes || undefined,
      order: editingItem.order ?? items.filter((i) => i.tabId === activeTabId).length,
      active: editingItem.active ?? true,
      titleColor: editingItem.titleColor,
      descriptionColor: editingItem.descriptionColor,
      priceColor: editingItem.priceColor,
    };
    if (isNew) setItems((prev) => [...prev, item]);
    else setItems((prev) => prev.map((i) => i.id === item.id ? item : i));
    setEditingItem(null);
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    setSaveError("");
    try {
      const res = await fetch(apiPath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tabs, items }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error ?? `Server error ${res.status}`);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setSaveError("Failed to save: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setSaving(false);
    }
  }

  const activeItems = items.filter((i) => i.tabId === activeTabId).sort((a, b) => a.order - b.order);
  const activeTab = tabs.find((t) => t.id === activeTabId);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-gray-400 py-10">
        <Loader2 size={16} className="animate-spin" />
        <span className="text-sm">Loading...</span>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg text-gray-800" style={{ fontFamily: "var(--font-display)" }}>
          {pageLabel}
        </h2>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-4 py-2 bg-[#C97D5A] text-white text-xs tracking-widest uppercase hover:bg-[#b86d4a] transition-colors disabled:opacity-60"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          {saving ? "Saving..." : saved ? "Saved!" : "Save"}
        </button>
      </div>

      {saveError && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-xs rounded-sm">
          {saveError}
        </div>
      )}

      {/* Tabs row */}
      <div className="mb-4">
        <div className="flex items-center gap-1 flex-wrap border-b border-gray-200 pb-px mb-2">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleTabDragEnd}>
            <SortableContext items={tabs.map((t) => t.id)} strategy={verticalListSortingStrategy}>
              {tabs.map((tab) => (
                <SortableTab
                  key={tab.id}
                  tab={tab}
                  active={tab.id === activeTabId}
                  onClick={() => setActiveTabId(tab.id)}
                  onLabelChange={updateTabLabel}
                  onRemove={removeTab}
                />
              ))}
            </SortableContext>
          </DndContext>
          <div className="flex items-center gap-1 ml-1">
            <button
              onClick={() => setAddingFromToast(true)}
              title="Sections laid out the way Toast is: one per Toast group, or a whole Toast menu"
              className="flex items-center gap-1 px-2 py-1.5 text-[10px] tracking-widest uppercase text-[#C97D5A] hover:underline"
            >
              <Plus size={12} /> From Toast
            </button>
            {([
              ["bible", "Bible testament", "Cocktail cards from a testament's chapters, for a menu that isn't on Toast yet"],
              ["cocktails", "By hand", "Cocktail cards you type in yourself"],
              ["pdf", "PDF", "An uploaded PDF menu"],
            ] as const).map(([kind, text, title]) => (
              <button
                key={kind}
                onClick={() => addTab(kind)}
                title={title}
                className="flex items-center gap-1 px-2 py-1.5 text-[10px] tracking-widest uppercase text-gray-400 hover:text-[#C97D5A] transition-colors"
              >
                <Plus size={12} /> {text}
              </button>
            ))}
          </div>
        </div>
      </div>

      {activeTab && (
        <p className="text-[11px] text-gray-400 mb-3">
          Double-click a section&apos;s name to rename it (the website only — Toast is never changed); drag to reorder. Guests see sections in this order.
        </p>
      )}

      {activeTab && (
        <div className="mb-4 flex items-center justify-between gap-3 flex-wrap bg-white border border-gray-200 rounded-sm px-4 py-3">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" className="accent-[#C97D5A]" checked={activeTab.active} onChange={(e) => updateTab(activeTab.id, { active: e.target.checked })} />
            Show this section to guests
          </label>
          <a href="/menu?preview=1" target="_blank" rel="noreferrer" className="text-[10px] tracking-widest uppercase text-[#C97D5A] hover:underline">
            Preview the menu (after saving) ↗
          </a>
        </div>
      )}

      {activeTab && (
        <div className="mb-4">
          <ComingSoonPanel tab={activeTab} tabs={tabs} onChange={(patch) => updateTab(activeTab.id, patch)} />
        </div>
      )}

      {activeTab?.kind === "bible" ? (
        <BibleChapterPanel
          tab={activeTab}
          onChange={(patch) => updateTab(activeTab.id, patch)}
          onAddChapters={(chs, testamentId) => addBibleChapters(activeTab, chs, testamentId)}
        />
      ) : activeTab?.kind === "toast" ? (
        <ToastChapterPanel tab={activeTab} onChange={(patch) => updateTab(activeTab.id, patch)} />
      ) : activeTab?.kind === "pdf" ? (
        <PdfTabPanel tab={activeTab} onChange={(patch) => updateTab(activeTab.id, patch)} />
      ) : (
        <>
          {/* Items */}
          <div className="space-y-2 mb-4">
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleItemDragEnd}>
              <SortableContext items={activeItems.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                {activeItems.map((item) => (
                  <SortableItem
                    key={item.id}
                    item={item}
                    onEdit={openEditItem}
                    onRemove={removeItem}
                  />
                ))}
              </SortableContext>
            </DndContext>
          </div>

          <button
            onClick={openNewItem}
            className="w-full flex items-center justify-center gap-2 py-3 border border-dashed border-gray-200 text-gray-400 hover:text-[#C97D5A] hover:border-[#C97D5A]/30 transition-colors text-xs tracking-widest uppercase rounded-sm"
          >
            <Plus size={14} /> Add Cocktail
          </button>
        </>
      )}

      {addingFromToast && <AddFromToast onAdd={addTabs} onClose={() => setAddingFromToast(false)} />}

      {/* Edit modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-gray-200 shadow-xl w-full max-w-lg p-6 rounded-sm my-8">
            <h2 className="text-lg text-gray-800 mb-4" style={{ fontFamily: "var(--font-display)" }}>
              {editingItem.id ? "Edit Cocktail" : "New Cocktail"}
            </h2>
            <div className="space-y-4">

              {/* Name */}
              <div>
                <div className="flex items-end justify-between mb-1">
                  <label className="block text-[10px] tracking-widest uppercase text-gray-400">Name *</label>
                  <ColorPicker
                    label="Title color"
                    value={editingItem.titleColor}
                    onChange={(hex) => setEditingItem((v) => ({ ...v, titleColor: hex }))}
                  />
                </div>
                <input
                  type="text"
                  value={editingItem.title ?? ""}
                  onChange={(e) => setEditingItem((v) => ({ ...v, title: e.target.value }))}
                  className="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm px-3 py-2 outline-none focus:border-[#C97D5A]/50 rounded-sm"
                />
              </div>

              {/* Price */}
              <div>
                <div className="flex items-end justify-between mb-1">
                  <label className="block text-[10px] tracking-widest uppercase text-gray-400">Price</label>
                  <ColorPicker
                    label="Price color"
                    value={editingItem.priceColor}
                    onChange={(hex) => setEditingItem((v) => ({ ...v, priceColor: hex }))}
                  />
                </div>
                <input
                  type="text"
                  value={editingItem.price ?? ""}
                  onChange={(e) => setEditingItem((v) => ({ ...v, price: e.target.value }))}
                  className="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm px-3 py-2 outline-none focus:border-[#C97D5A]/50 rounded-sm"
                />
              </div>

              {/* Description */}
              <div>
                <div className="flex items-end justify-between mb-1">
                  <label className="block text-[10px] tracking-widest uppercase text-gray-400">Extra Description (optional)</label>
                  <ColorPicker
                    label="Desc color"
                    value={editingItem.descriptionColor}
                    onChange={(hex) => setEditingItem((v) => ({ ...v, descriptionColor: hex }))}
                  />
                </div>
                <textarea
                  rows={3}
                  value={editingItem.description ?? ""}
                  onChange={(e) => setEditingItem((v) => ({ ...v, description: e.target.value }))}
                  className="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm px-3 py-2 outline-none resize-none focus:border-[#C97D5A]/50 rounded-sm"
                />
              </div>

              {/* Cocktail photo */}
              <ImagePicker
                label="Photo"
                value={editingItem.carouselImageUrl}
                onChange={(url) => setEditingItem((v) => ({ ...v, carouselImageUrl: url }))}
              />

              {/* Alt text */}
              <div>
                <label className="block text-[10px] tracking-widest uppercase text-gray-400 mb-1">Image Alt Text</label>
                <input
                  type="text"
                  value={editingItem.alt ?? ""}
                  onChange={(e) => setEditingItem((v) => ({ ...v, alt: e.target.value }))}
                  placeholder="e.g. A Hugo Ascending cocktail in a coupe glass"
                  className="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm px-3 py-2 outline-none focus:border-[#C97D5A]/50 rounded-sm"
                />
              </div>

              {/* Back-of-card fields */}
              <div className="border-t border-gray-100 pt-3">
                <p className="text-[10px] tracking-widest uppercase text-gray-400 mb-3">
                  The card shows name, photo and tag line; tapping it opens the details laid out like the printed menu. (Sections from Toast fill these in from the Bible automatically.)
                </p>
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] tracking-widest uppercase text-gray-400 mb-1">Tag Line</label>
                    <input
                      type="text"
                      value={editingItem.tagLine ?? ""}
                      onChange={(e) => setEditingItem((v) => ({ ...v, tagLine: e.target.value }))}
                      placeholder="e.g. The beach was everything he dreamed of. The sun was not."
                      className="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm px-3 py-2 outline-none focus:border-[#C97D5A]/50 rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] tracking-widest uppercase text-gray-400 mb-1">Ingredients</label>
                    <textarea
                      rows={2}
                      value={editingItem.ingredients ?? ""}
                      onChange={(e) => setEditingItem((v) => ({ ...v, ingredients: e.target.value }))}
                      placeholder="e.g. Lemongrass Elderflower Liqueur, Gen-P, Bitter Bianco..."
                      className="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm px-3 py-2 outline-none resize-none focus:border-[#C97D5A]/50 rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] tracking-widest uppercase text-gray-400 mb-1">Flavor Description</label>
                    <textarea
                      rows={2}
                      value={editingItem.tastingNotes ?? ""}
                      onChange={(e) => setEditingItem((v) => ({ ...v, tastingNotes: e.target.value }))}
                      placeholder="e.g. [Winter Tiki, Hazelnut-Rich, Silky]"
                      className="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm px-3 py-2 outline-none resize-none focus:border-[#C97D5A]/50 rounded-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] tracking-widest uppercase text-gray-400 mb-1">Notable Notes</label>
                    <textarea
                      rows={2}
                      value={editingItem.notableNotes ?? ""}
                      onChange={(e) => setEditingItem((v) => ({ ...v, notableNotes: e.target.value }))}
                      placeholder="The story paragraph from the printed menu"
                      className="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm px-3 py-2 outline-none resize-none focus:border-[#C97D5A]/50 rounded-sm"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-gray-500">
                <input
                  type="checkbox"
                  checked={editingItem.active ?? true}
                  onChange={(e) => setEditingItem((v) => ({ ...v, active: e.target.checked }))}
                  className="accent-[#C97D5A]"
                />
                Active (visible to customers)
              </label>
            </div>
            <div className="flex gap-2 mt-5">
              <button onClick={saveItem} className="flex-1 py-2.5 bg-[#C97D5A] text-white text-xs tracking-widest uppercase hover:bg-[#b86d4a] transition-colors">
                {editingItem.id ? "Update" : "Add"} Cocktail
              </button>
              <button onClick={() => setEditingItem(null)} className="px-5 py-2.5 border border-gray-200 text-gray-500 text-xs tracking-widest uppercase hover:border-gray-400 transition-colors">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SortableTab({ tab, active, onClick, onLabelChange, onRemove }: {
  tab: MenuTab; active: boolean;
  onClick: () => void;
  onLabelChange: (id: string, label: string) => void;
  onRemove: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: tab.id });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const [editing, setEditing] = useState(false);

  return (
    <div ref={setNodeRef} style={style} title={tab.active ? undefined : "Hidden from guests"} className={clsx("flex items-center border-b-2 -mb-px", active ? "border-[#C97D5A]" : "border-transparent", !tab.active && "opacity-50")}>
      <button {...attributes} {...listeners} className="text-gray-300 hover:text-gray-500 px-1 cursor-grab active:cursor-grabbing touch-none">
        <GripVertical size={12} />
      </button>
      {tab.kind === "pdf" ? <FileText size={11} className="text-gray-400" aria-label="PDF section" />
        : tab.kind === "bible" ? <BookOpen size={11} className="text-[#C97D5A]" aria-label="Bible testament" />
        : tab.kind === "toast" ? <Radio size={11} className="text-[#C97D5A]" aria-label="Live from Toast" />
        : <Martini size={11} className="text-gray-300" aria-label="Cocktails by hand" />}
      {tab.launchAt && Date.parse(tab.launchAt) > Date.now() && <span className="text-[8px] tracking-widest bg-[#C97D5A] text-white px-1 rounded-sm ml-1">SOON</span>}
      {editing ? (
        <input
          type="text"
          value={tab.label}
          onChange={(e) => onLabelChange(tab.id, e.target.value)}
          onBlur={() => setEditing(false)}
          autoFocus
          className="bg-transparent text-xs text-gray-700 outline-none border-b border-[#C97D5A] px-1 w-24"
        />
      ) : (
        <button onClick={onClick} onDoubleClick={() => setEditing(true)} className={clsx("text-xs tracking-wider uppercase px-2 py-2 transition-colors", active ? "text-[#C97D5A]" : "text-gray-500 hover:text-gray-800")}>
          {tab.label}
        </button>
      )}
      <button onClick={() => onRemove(tab.id)} className="text-gray-300 hover:text-red-500 px-1 transition-colors">
        <Trash2 size={10} />
      </button>
    </div>
  );
}

function SortableItem({ item, onEdit, onRemove }: { item: MenuItem; onEdit: (item: MenuItem) => void; onRemove: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };

  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-3 p-3 bg-white border border-gray-200 cursor-pointer hover:border-[#C97D5A]/40 transition-colors rounded-sm" onClick={() => onEdit(item)}>
      <button {...attributes} {...listeners} onClick={(e) => e.stopPropagation()} className="text-gray-300 hover:text-gray-500 cursor-grab shrink-0 touch-none">
        <GripVertical size={14} />
      </button>
      {item.carouselImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.carouselImageUrl} alt="" className="w-10 h-10 object-cover rounded-sm shrink-0 border border-gray-200" />
      )}
      <div className="flex-1 min-w-0">
        <p className="text-gray-700 text-xs tracking-wider">{item.title}</p>
        {item.price && <p className="text-[#C97D5A] text-xs">{item.price}</p>}
        {item.description && <p className="text-gray-400 text-xs truncate">{item.description}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {item.menuPageImageUrl && (
          <span className="text-[9px] text-gray-400 tracking-widest uppercase bg-gray-100 px-1.5 py-0.5 rounded-sm">Menu img</span>
        )}
        {!item.active && <span className="text-[10px] text-gray-400 tracking-widest uppercase">Hidden</span>}
      </div>
      <button onClick={(e) => { e.stopPropagation(); onRemove(item.id); }} className="text-gray-300 hover:text-red-500 transition-colors shrink-0">
        <Trash2 size={13} />
      </button>
    </div>
  );
}

// Default export for /admin/menu
export default function AdminMenuPage() {
  return <MenuAdminPanel pageLabel="Menu Sections (from Toast)" apiPath="/api/admin/menu" />;
}
