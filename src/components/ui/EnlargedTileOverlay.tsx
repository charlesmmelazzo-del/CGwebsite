"use client";
import { useEffect } from "react";
import Image from "next/image";
import { X } from "lucide-react";
import type { MenuItem } from "@/types";

interface Props {
  item: MenuItem;
  onClose: () => void;
  textColor: string;
  mutedColor: string;
  bgColor: string;
  /** Kept for callers that still pass it; the details now open as one page, like the printed menu. */
  startFlipped?: boolean;
}

/** "[Winter Tiki, Silky]" as on the printed menu (brackets added when the Bible's text has none). */
function bracketed(s: string): string {
  const t = s.trim();
  return /^\[.*\]$/.test(t) ? t : `[${t.replace(/^\[|\]$/g, "")}]`;
}

/**
 * A cocktail's page, laid out like its page in the printed menu:
 *   CHAPTER (top right) · photo · Name [price] · ingredients (italic) · [flavor description] · tag line · notable notes
 */
export default function EnlargedTileOverlay({ item, onClose, textColor, mutedColor, bgColor }: Props) {
  const imgSrc = item.carouselImageUrl ?? item.imageUrl;
  const price = (item.price ?? "").replace(/^\$/, "").trim();

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", handleKey); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <>
      <div className="fixed inset-0 z-[200] bg-black/70 animate-fade-in" onClick={onClose} />
      <div className="fixed inset-0 z-[201] flex items-center justify-center p-4 pt-[calc(var(--header-h,52px)+12px)] md:p-6 md:pt-[calc(var(--header-h,72px)+16px)] pointer-events-none">
        <div className="pointer-events-auto relative w-full max-h-full flex flex-col" style={{ maxWidth: "440px" }}>
          <button
            onClick={(e) => { e.stopPropagation(); onClose(); }}
            className="absolute -top-2 -right-2 z-10 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
            aria-label="Close"
          >
            <X size={16} />
          </button>
          <article
            className="overflow-y-auto overscroll-contain"
            style={{ backgroundColor: bgColor, border: `1px solid ${textColor}20`, borderRadius: "2px", color: textColor }}
          >
            {item.chapter && (
              <p className="px-5 pt-4 pb-2 text-right tracking-[0.18em] uppercase text-sm" style={{ fontFamily: "var(--font-display)" }}>
                {item.chapter}
              </p>
            )}
            <div className={`relative w-full aspect-[4/3] ${item.chapter ? "" : "mt-0"}`} style={{ backgroundColor: `${textColor}0f` }}>
              {imgSrc ? (
                <Image src={imgSrc} alt={item.alt ?? item.title} fill className="object-cover" sizes="440px" />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="select-none opacity-20" style={{ fontFamily: "var(--font-display)", fontSize: "3rem" }}>CG</span>
                </div>
              )}
            </div>
            <div className="px-5 pt-4 pb-6 space-y-2">
              <h2 className="text-xl md:text-2xl leading-snug" style={{ fontFamily: "var(--font-display)", color: item.titleColor ?? textColor }}>
                {item.title}
                {price && <span style={{ color: item.priceColor ?? textColor }}> [{price}]</span>}
              </h2>
              {item.ingredients && (
                <p className="italic font-medium leading-snug text-[0.95rem]">{item.ingredients}</p>
              )}
              {item.tastingNotes && (
                <p className="italic leading-snug text-[0.95rem]" style={{ color: textColor, opacity: 0.78 }}>{bracketed(item.tastingNotes)}</p>
              )}
              {item.tagLine && (
                <p className="italic leading-snug text-[0.95rem]" style={{ color: textColor, opacity: 0.78 }}>{item.tagLine}</p>
              )}
              {item.notableNotes && (
                <p className="pt-2 leading-relaxed text-[0.95rem] text-justify hyphens-auto">{item.notableNotes}</p>
              )}
              {item.description && item.description !== item.tagLine && (
                <p className="pt-1 leading-relaxed text-sm" style={{ color: item.descriptionColor ?? mutedColor }}>{item.description}</p>
              )}
              {item.comingSoon && (
                <p className="pt-3 text-[11px] tracking-[0.2em] uppercase" style={{ color: "#C97D5A" }}>{item.comingSoon}</p>
              )}
            </div>
          </article>
        </div>
      </div>
    </>
  );
}
