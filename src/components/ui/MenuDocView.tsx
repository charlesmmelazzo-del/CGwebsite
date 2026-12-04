"use client";

import type { MenuTab } from "@/types";
import MenuPdfView from "./MenuPdfView";
import BarMenuView from "./BarMenuView";

/** A section that isn't cocktail cards: an uploaded PDF, or a text menu live from Toast (a Toast section shown as
 *  photo cards has no `bar` and goes with the cards). */
export function isDocTab(tab: MenuTab | undefined): boolean {
  return !!tab && (tab.kind === "pdf" || (tab.kind === "toast" && !!tab.bar));
}
/** Whether a doc chapter has anything to show. */
export function docHasContent(tab: MenuTab): boolean {
  return tab.kind === "pdf" ? !!tab.pdfPages?.length : tab.kind === "toast" ? !!tab.bar?.sections.length : false;
}

export default function MenuDocView({ tab, textColor, mutedColor, bgColor, layout }: { tab: MenuTab; textColor: string; mutedColor: string; bgColor?: string; layout: "spread" | "stack" }) {
  if (tab.kind === "toast") return <BarMenuView tab={tab} textColor={textColor} mutedColor={mutedColor} bgColor={bgColor} />;
  return <MenuPdfView tab={tab} textColor={textColor} mutedColor={mutedColor} layout={layout} />;
}
