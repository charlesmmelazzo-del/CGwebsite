import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { MenuTab } from "@/types";

// GET — return all menu tabs and items
export async function GET() {
  try {
    const sb = getSupabaseAdmin();
    const [tabsRes, itemsRes] = await Promise.all([
      sb.from("menu_tabs").select("*").order("order"),
      sb.from("menu_items").select("*").order("order"),
    ]);
    const tabs = (tabsRes.data ?? []).map((r) => ({
      id: r.id,
      label: r.label,
      order: r.order,
      active: r.active,
      kind: r.kind ?? "cocktails",
      pdfUrl: r.pdf_url ?? undefined,
      pdfPages: r.pdf_pages ?? undefined,
      launchAt: r.launch_at ?? undefined,
      replacesTabId: r.replaces_tab_id ?? undefined,
      live: r.live ?? undefined,
    }));
    const items = (itemsRes.data ?? []).map((r) => ({
      id: r.id,
      tabId: r.tab_id,
      title: r.title,
      description: r.description ?? undefined,
      price: r.price ?? undefined,
      carouselImageUrl: r.carousel_image_url ?? undefined,
      menuPageImageUrl: r.menu_page_image_url ?? undefined,
      alt: r.alt ?? undefined,
      tagLine: r.tag_line ?? undefined,
      ingredients: r.ingredients ?? undefined,
      tastingNotes: r.tasting_notes ?? undefined,
      notableNotes: r.notable_notes ?? undefined,
      order: r.order,
      active: r.active,
      titleColor: r.title_color ?? undefined,
      descriptionColor: r.description_color ?? undefined,
      priceColor: r.price_color ?? undefined,
    }));
    return NextResponse.json({ tabs, items });
  } catch (e) {
    console.error("[GET /api/admin/menu]", e);
    return NextResponse.json({ tabs: [], items: [] });
  }
}

// POST — full replace: upsert everything in the payload, delete anything not in it
export async function POST(req: NextRequest) {
  try {
    const { tabs, items } = await req.json();
    const sb = getSupabaseAdmin();

    const newTabIds: string[] = (tabs ?? []).map((t: { id: string }) => t.id);
    const newItemIds: string[] = (items ?? []).map((i: { id: string }) => i.id);

    // 1. Find and delete tabs that were removed
    const { data: existingTabs } = await sb.from("menu_tabs").select("id");
    const tabsToDelete = (existingTabs ?? [])
      .map((r) => r.id)
      .filter((id) => !newTabIds.includes(id));
    if (tabsToDelete.length) {
      // Cascade: also remove their items first (in case FK doesn't cascade)
      await sb.from("menu_items").delete().in("tab_id", tabsToDelete);
      await sb.from("menu_tabs").delete().in("id", tabsToDelete);
    }

    // 2. Find and delete items that were removed (within remaining tabs)
    const { data: existingItems } = await sb.from("menu_items").select("id");
    const itemsToDelete = (existingItems ?? [])
      .map((r) => r.id)
      .filter((id) => !newItemIds.includes(id));
    if (itemsToDelete.length) {
      await sb.from("menu_items").delete().in("id", itemsToDelete);
    }

    // 3. Upsert tabs
    if (newTabIds.length) {
      const { error: tabErr } = await sb.from("menu_tabs").upsert(
        tabs.map((t: MenuTab) => ({
          id: t.id,
          label: t.label,
          order: t.order,
          active: t.active,
          kind: t.kind ?? "cocktails",
          pdf_url: t.pdfUrl ?? null,
          pdf_pages: t.pdfPages ?? null,
          launch_at: t.launchAt ?? null,
          replaces_tab_id: t.replacesTabId ?? null,
          live: t.live ?? null,
        })),
        { onConflict: "id" }
      );
      if (tabErr) throw tabErr;
    }

    // 4. Upsert items
    if (newItemIds.length) {
      const { error: itemErr } = await sb.from("menu_items").upsert(
        items.map((i: {
          id: string; tabId: string; title: string; description?: string;
          price?: string; carouselImageUrl?: string; menuPageImageUrl?: string;
          alt?: string; tagLine?: string; ingredients?: string;
          tastingNotes?: string; notableNotes?: string;
          order: number; active: boolean; titleColor?: string;
          descriptionColor?: string; priceColor?: string;
        }) => ({
          id: i.id,
          tab_id: i.tabId,
          title: i.title,
          description: i.description ?? null,
          price: i.price ?? null,
          carousel_image_url: i.carouselImageUrl ?? null,
          menu_page_image_url: i.menuPageImageUrl ?? null,
          alt: i.alt ?? null,
          tag_line: i.tagLine ?? null,
          ingredients: i.ingredients ?? null,
          tasting_notes: i.tastingNotes ?? null,
          notable_notes: i.notableNotes ?? null,
          order: i.order,
          active: i.active,
          title_color: i.titleColor ?? null,
          description_color: i.descriptionColor ?? null,
          price_color: i.priceColor ?? null,
        })),
        { onConflict: "id" }
      );
      if (itemErr) throw itemErr;
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : (e as { message?: string })?.message ?? JSON.stringify(e);
    console.error("[POST /api/admin/menu]", msg, e);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

// DELETE — remove a tab or item by id
export async function DELETE(req: NextRequest) {
  try {
    const { id, type } = await req.json();
    if (!id || !type) {
      return NextResponse.json({ success: false, error: "id and type required" }, { status: 400 });
    }
    const sb = getSupabaseAdmin();
    if (type === "tab") {
      // Delete the tab and all its items
      await Promise.all([
        sb.from("menu_items").delete().eq("tab_id", id),
        sb.from("menu_tabs").delete().eq("id", id),
      ]);
    } else {
      const { error } = await sb.from("menu_items").delete().eq("id", id);
      if (error) throw error;
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : (e as { message?: string })?.message ?? JSON.stringify(e);
    console.error("[DELETE /api/admin/menu]", msg, e);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
