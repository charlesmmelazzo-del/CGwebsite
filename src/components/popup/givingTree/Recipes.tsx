"use client";

// ─── Take-home Christmas recipes ─────────────────────────────────────────────
// Swipeable cards, one cocktail each (single-drink recipe). A card opens to
// show the method and every make-ahead recipe it needs (syrups, infusions),
// each scaled to about half a quart. Recipes live in
// lib/givingTree/takeHomeRecipes.ts; art comes from the pop-up's cocktail list
// when a cocktail there has the same name.

import { useCallback, useEffect, useRef, useState } from "react";
import { COPY } from "@/lib/givingTree/copy";
import { PREPS, STORAGE, TAKE_HOME_COCKTAILS, type Prep, type TakeHomeCocktail } from "@/lib/givingTree/takeHomeRecipes";
import type { PopupCocktail } from "@/lib/popup/types";

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

function PrepSection({ prep, open, onToggle }: { prep: Prep; open: boolean; onToggle: () => void }) {
  return (
    <div className="gt-prep" data-open={open ? "true" : "false"}>
      <button type="button" className="gt-prep-head" aria-expanded={open} onClick={onToggle}>
        <span>
          <span className="gt-prep-kind">{COPY.recipePrepKind[prep.kind]}</span>
          <span className="gt-display block">{prep.name}</span>
        </span>
        <span className="gt-prep-chevron" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div className="gt-prep-body">
          <p className="gt-small gt-muted">{prep.makes}</p>
          <ul className="gt-recipe-list">
            {prep.ingredients.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
          <ol className="gt-recipe-steps">
            {prep.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p className="gt-recipe-keep">{STORAGE[prep.kind]}</p>
        </div>
      )}
    </div>
  );
}

function RecipeCard({
  c,
  art,
  open,
  onToggle,
  onOpenPrep,
}: {
  c: TakeHomeCocktail;
  art?: PopupCocktail;
  open: boolean;
  onToggle: () => void;
  onOpenPrep: (prepId: string) => void;
}) {
  const [openPreps, setOpenPreps] = useState<Set<string>>(new Set());
  const preps = c.ingredients.map((i) => i.prep).filter((p): p is string => !!p && !!PREPS[p]);
  const togglePrep = (id: string) =>
    setOpenPreps((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  // Tapping a house-made ingredient opens the card and that recipe.
  const jumpToPrep = (id: string) => {
    if (!open) onToggle();
    setOpenPreps((cur) => new Set(cur).add(id));
    onOpenPrep(id);
  };

  return (
    <article className="gt-card gt-recipe-card" aria-label={c.name}>
      {art?.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- admin-uploaded art
        <img src={art.imageUrl} alt="" className="gt-recipe-art" />
      )}
      <header className="text-center space-y-1">
        <h2 className="gt-display text-[length:var(--gt-size-xl)] leading-tight">{c.name}</h2>
        <p className="gt-small gt-muted">{c.flavor}</p>
      </header>

      <section>
        <h3 className="gt-recipe-h">{COPY.recipeOneDrink}</h3>
        <ul className="gt-recipe-ings">
          {c.ingredients.map((i) => (
            <li key={i.item}>
              <span className="gt-recipe-amt">{i.amount}</span>
              {i.prep && PREPS[i.prep] ? (
                <button type="button" className="gt-recipe-link" onClick={() => jumpToPrep(i.prep!)}>
                  {i.item}
                  <span className="gt-recipe-tag">{COPY.recipeHouseMade}</span>
                </button>
              ) : (
                <span>{i.item}</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <button type="button" className="gt-btn gt-btn-primary w-full" aria-expanded={open} onClick={onToggle}>
        {open ? COPY.recipeHide : COPY.recipeShow}
      </button>

      {open && (
        <div className="space-y-4 gt-fade-in">
          <section>
            <h3 className="gt-recipe-h">{COPY.recipeMethod}</h3>
            <ol className="gt-recipe-steps">
              {c.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            {c.glass && (
              <p className="gt-small gt-muted mt-2">
                <span className="font-semibold">{COPY.recipeGlass}:</span> {c.glass}
              </p>
            )}
          </section>

          {preps.length > 0 && (
            <section className="space-y-2">
              <h3 className="gt-recipe-h">{COPY.recipeMakeAhead}</h3>
              <p className="gt-small gt-muted">{COPY.recipeMakeAheadIntro}</p>
              {preps.map((id) => (
                <div key={id} id={`gt-prep-${c.id}-${id}`}>
                  <PrepSection prep={PREPS[id]} open={openPreps.has(id)} onToggle={() => togglePrep(id)} />
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </article>
  );
}

export default function Recipes({
  cocktails,
  onBack,
  onView,
}: {
  cocktails: PopupCocktail[];
  onBack: () => void;
  onView?: (name: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [openCards, setOpenCards] = useState<Set<string>>(new Set());
  const artByName = new Map(cocktails.map((c) => [norm(c.name), c]));
  const list = TAKE_HOME_COCKTAILS;

  const goTo = useCallback((i: number) => {
    const el = track.current?.children[i] as HTMLElement | undefined;
    el?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, []);

  // Which card is centered, from the scroll position.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const mid = el.scrollLeft + el.clientWidth / 2;
        let best = 0;
        let bestD = Infinity;
        Array.from(el.children).forEach((child, i) => {
          const c = child as HTMLElement;
          const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        });
        setIndex(best);
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  // Count each cocktail viewed, once per visit.
  const viewRef = useRef(onView);
  viewRef.current = onView;
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const name = list[index]?.name;
    if (!name || seen.current.has(name)) return;
    seen.current.add(name);
    viewRef.current?.(name);
  }, [index, list]);

  const toggleCard = (id: string) =>
    setOpenCards((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="h-full overflow-y-auto gt-recipes">
      <div className="max-w-[var(--gt-sheet-max)] mx-auto px-3 pt-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h1 className="gt-display text-[length:var(--gt-size-xl)]">{COPY.recipesTitle}</h1>
          <button type="button" className="gt-btn gt-btn-small" onClick={onBack}>
            {COPY.back}
          </button>
        </div>
        <p className="gt-muted">{COPY.recipesIntro}</p>
      </div>

      <div className="gt-recipe-nav gt-noscroll" aria-label={COPY.recipesTitle}>
        {list.map((c, i) => (
          <button
            key={c.id}
            type="button"
            className="gt-chip"
            aria-pressed={i === index}
            onClick={() => goTo(i)}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-center gap-3 pt-2">
        <button type="button" className="gt-btn gt-btn-small gt-btn-icon" aria-label={COPY.recipePrev} disabled={index === 0} onClick={() => goTo(index - 1)}>
          ←
        </button>
        <div className="flex gap-2" aria-hidden="true">
          {list.map((c, i) => (
            <span key={c.id} className="gt-recipe-dot" data-on={i === index ? "true" : "false"} />
          ))}
        </div>
        <button
          type="button"
          className="gt-btn gt-btn-small gt-btn-icon"
          aria-label={COPY.recipeNext}
          disabled={index === list.length - 1}
          onClick={() => goTo(index + 1)}
        >
          →
        </button>
      </div>
      <div ref={track} className="gt-recipe-track gt-noscroll pb-8">
        {list.map((c) => (
          <div key={c.id} className="gt-recipe-slide">
            <RecipeCard
              c={c}
              art={artByName.get(norm(c.name))}
              open={openCards.has(c.id)}
              onToggle={() => toggleCard(c.id)}
              onOpenPrep={(prepId) =>
                setTimeout(() => document.getElementById(`gt-prep-${c.id}-${prepId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60)
              }
            />
          </div>
        ))}
      </div>

    </div>
  );
}
