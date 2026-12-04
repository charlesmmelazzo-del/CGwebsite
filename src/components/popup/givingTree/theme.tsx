// ─── The Giving Tree — the look, in one place (12) ───────────────────────────
//
// Bare-bones on purpose. Every component styles itself through the variables
// and .gt-* classes below, so applying the final mood board is a change to
// this file (and the copy file), not to the components.

const CSS = `
.gt-root {
  /* Colors */
  /* Art direction: a bare branch tree with felt ornaments on a warm plaster
     wall, a red pot, and a dark framed artwork for the night sky. */
  --gt-bg: #efe9e1;
  --gt-sky: #1f1b19;
  --gt-sky-2: #3a302b;
  --gt-sky-ink: #f3ece2;
  --gt-surface: #fbf8f3;
  --gt-surface-ink: #2a2622;
  --gt-ink: #2a2622;
  --gt-ink-soft: rgba(42, 38, 34, 0.66);
  --gt-line: rgba(42, 38, 34, 0.18);
  --gt-accent: #e1251b;
  --gt-accent-ink: #fff8f2;
  --gt-tree: #2c5a3a;
  --gt-tree-dark: #1b3a26;
  --gt-tree-edge: #3a6e49;
  --gt-pot: #e2231a;
  --gt-pot-top: #f0473c;
  --gt-garland-gold: #d8b45a;
  --gt-garland-bead: #fff1c4;
  --gt-stage: #f3eee7;
  --gt-stage-2: #e6ded3;
  --gt-brass: #b98a4e;
  --gt-thread: rgba(120, 100, 80, 0.55);
  --gt-topper: #6e1a4b;
  --gt-trunk: #c99a64;
  --gt-zone-volunteer: #27448f;
  --gt-zone-gift: #e1251b;
  --gt-zone-cash: #1f6b4f;
  --gt-star: #fff4dc;
  --gt-intro-bg: #efe9e1;
  --gt-intro-ink: #2a2622;
  --gt-stocking-volunteer: #27448f;
  --gt-stocking-gift: #e1251b;
  --gt-stocking-cash: #1f6b4f;
  --gt-stocking-cuff: #fbf8f3;
  --gt-garland: #c99a64;
  --gt-tabs-h: 60px;
  --gt-danger: #b3261e;
  --gt-banner: #fde68a;
  --gt-banner-ink: #3b2f05;
  /* Type */
  /* Brand: Futura Medium (Jost where Futura isn't installed). */
  --gt-font: "Futura", var(--font-futura-fallback), ui-sans-serif, system-ui, sans-serif;
  --gt-font-display: "Futura", var(--font-futura-fallback), ui-sans-serif, system-ui, sans-serif;
  --gt-size-s: 13px;
  --gt-size-m: 15px;
  --gt-size-l: 19px;
  --gt-size-xl: 26px;
  /* Spacing and shape */
  --gt-space: 12px;
  --gt-radius: 10px;
  --gt-sheet-max: 560px;

  font-family: var(--gt-font);
  font-size: var(--gt-size-m);
  color: var(--gt-ink);
  background: var(--gt-bg);
}
.gt-root *:focus-visible { outline: 3px solid var(--gt-accent); outline-offset: 2px; }
.gt-display { font-family: var(--gt-font-display); font-weight: 500; }
.gt-noscroll { scrollbar-width: none; }
.gt-noscroll::-webkit-scrollbar { display: none; }
.gt-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 44px; padding: 0 16px; border-radius: var(--gt-radius);
  border: 1px solid var(--gt-line); background: transparent; color: inherit;
  font: inherit; cursor: pointer; text-decoration: none;
}
.gt-btn[disabled] { opacity: 0.5; cursor: default; }
.gt-btn-primary { background: var(--gt-accent); color: var(--gt-accent-ink); border-color: var(--gt-accent); font-weight: 600; }
.gt-btn-small { min-height: 36px; padding: 0 12px; font-size: var(--gt-size-s); }
.gt-btn-icon { width: 36px; padding: 0; font-size: 18px; }
.gt-select {
  min-height: 36px; padding: 0 30px 0 12px; border-radius: var(--gt-radius); border: 1px solid var(--gt-line);
  background: transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%23f4efe4' stroke-width='1.6'/%3E%3C/svg%3E") no-repeat right 11px center;
  color: inherit; font: inherit; font-size: var(--gt-size-s); appearance: none; -webkit-appearance: none; cursor: pointer;
}
.gt-select option { color: #1d1d1b; }
.gt-card { background: var(--gt-surface); color: var(--gt-surface-ink); border-radius: var(--gt-radius); }
.gt-card .gt-btn { border-color: rgba(0,0,0,0.2); }
.gt-card .gt-btn-primary { border-color: var(--gt-accent); }
.gt-muted { opacity: 0.72; }
.gt-small { font-size: var(--gt-size-s); }
.gt-label { display: block; font-size: var(--gt-size-s); font-weight: 600; margin-bottom: 4px; }
.gt-input {
  width: 100%; min-height: 44px; padding: 8px 10px; border-radius: 8px;
  border: 1px solid rgba(0,0,0,0.25); background: #fff; color: #111; font: inherit;
}
.gt-banner { background: var(--gt-banner); color: var(--gt-banner-ink); font-size: var(--gt-size-s); padding: 6px 12px; text-align: center; }
.gt-error { color: var(--gt-danger); font-size: var(--gt-size-s); }
.gt-sheet {
  position: absolute; z-index: 30; left: 0; right: 0; bottom: 0; max-height: 55%;
  display: flex; flex-direction: column;
  background: var(--gt-surface); color: var(--gt-surface-ink);
  border-radius: var(--gt-radius) var(--gt-radius) 0 0; box-shadow: 0 -6px 24px rgba(0,0,0,0.35);
}
@media (min-width: 900px) {
  .gt-sheet { left: auto; top: 0; width: 360px; max-height: none; border-radius: 0; }
}
.gt-overlay { position: absolute; inset: 0; z-index: 40; background: rgba(0,0,0,0.55); display: flex; align-items: center; justify-content: center; padding: 16px; }
.gt-dialog { width: 100%; max-width: 440px; max-height: 100%; overflow-y: auto; }

/* Ornaments */
.gt-ornament {
  position: absolute; transform: translate(-50%, -50%); border-radius: 50%;
  display: flex; align-items: center; justify-content: center; text-align: center;
  border: 2px solid rgba(0,0,0,0.25); color: #1d1d1b; cursor: pointer; padding: 0;
  box-shadow: 0 2px 6px rgba(0,0,0,0.4); line-height: 1.05; overflow: hidden;
}
.gt-ornament[data-zone="volunteer"] { background: var(--gt-zone-volunteer); }
.gt-ornament[data-zone="gift"] { background: var(--gt-zone-gift); }
.gt-ornament[data-zone="cash"] { background: var(--gt-zone-cash); }
/* The stage the tree stands on: a warm plaster wall. */
/* The backdrop sits on the tab, not the tree view, so it stays put while the view grows in. */
.gt-tree-tab { background: radial-gradient(ellipse at 50% 40%, var(--gt-stage), var(--gt-stage-2)); }

/* Felt ornaments, in the art direction's colors. Ongoing drives change look
   after every pledge. No text on them: tap one to read it. */
.gt-ornament[data-variant] {
  border: 0; overflow: visible;
  background-image:
    radial-gradient(circle at 34% 30%, rgba(255,255,255,0.22), rgba(255,255,255,0) 46%),
    radial-gradient(circle at 66% 78%, rgba(0,0,0,0.22), rgba(0,0,0,0) 58%),
    url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='90' height='90'><filter id='f'><feTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.28 0'/></filter><rect width='100%' height='100%' filter='url(%23f)'/></svg>");
  box-shadow: 0 5px 9px rgba(70,45,25,0.28);
}
.gt-ornament-icon { color: rgba(255, 250, 243, 0.95); filter: drop-shadow(0 1px 1px rgba(0,0,0,0.25)); pointer-events: none; }
.gt-ornament[data-shape="cone"] .gt-ornament-icon { margin-top: 30%; }
/* Light felt gets a dark icon. */
.gt-ornament[data-variant="3"] .gt-ornament-icon, .gt-ornament[data-variant="7"] .gt-ornament-icon { color: rgba(42, 38, 34, 0.78); filter: none; }
.gt-ornament[data-shape="ball"] { border-radius: 50%; }
.gt-ornament[data-shape="egg"] { border-radius: 50% 50% 46% 46% / 42% 42% 58% 58%; }
.gt-ornament[data-shape="cone"] { border-radius: 0; clip-path: polygon(50% 0, 94% 92%, 50% 100%, 6% 92%); box-shadow: none; }
.gt-ornament[data-variant="0"] { background-color: #e1251b; }
.gt-ornament[data-variant="1"] { background-color: #1f6b4f; }
.gt-ornament[data-variant="2"] { background-color: #e88a1d; }
.gt-ornament[data-variant="3"] { background-color: #f1c6c3; }
.gt-ornament[data-variant="4"] { background-color: #d8962c; }
.gt-ornament[data-variant="5"] { background-color: #27448f; }
.gt-ornament[data-variant="6"] { background-color: #b5283a; }
.gt-ornament[data-variant="7"] { background-color: #e7dcc8; }
.gt-ornament[data-variant="8"] { background-color: #e0675a; }
.gt-ornament[data-variant="9"] { background-color: #d89a9a; }
.gt-ornament[data-fresh="true"] { animation: gt-hang 700ms cubic-bezier(.2,1.4,.4,1) both; }
@keyframes gt-hang { from { transform: translate(-50%, -140%) scale(0.2); opacity: 0; } to { transform: translate(-50%, -50%) scale(1); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .gt-ornament[data-fresh="true"] { animation: gt-fade 300ms both; } }
@keyframes gt-fade { from { opacity: 0; } to { opacity: 1; } }
.gt-ornament[data-dim="true"] { opacity: 0.18; pointer-events: none; animation: none; }
.gt-ornament-title { font-weight: 600; padding: 0 6%; word-break: break-word; }
.gt-meter { height: 6px; border-radius: 3px; background: rgba(0,0,0,0.15); overflow: hidden; }
.gt-meter > span { display: block; height: 100%; background: var(--gt-accent); }
/* The key under the tree: each icon, and a tap-to-filter chip. */
.gt-legend { border-top: 1px solid var(--gt-line); background: var(--gt-bg); }
.gt-chip {
  display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 12px; border-radius: 999px;
  border: 1px solid var(--gt-line); background: var(--gt-surface); color: var(--gt-ink);
  font-size: var(--gt-size-s); font-weight: 500; white-space: nowrap; cursor: pointer;
}
.gt-chip[aria-pressed="true"] { background: var(--gt-ink); color: var(--gt-bg); border-color: var(--gt-ink); }
.gt-chip-icon { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; background: var(--gt-accent); color: var(--gt-accent-ink); }
.gt-chip-icon[data-type="cash"] { background: #1f6b4f; }
.gt-chip-icon[data-type="volunteer"] { background: #27448f; }
.gt-zone-label {
  position: absolute; transform: translate(-50%, -50%); padding: 3px 12px; border-radius: 999px;
  background: rgba(239,233,225,0.92); color: #2a2622; border: 1px solid rgba(42,38,34,0.18);
  font-family: var(--gt-font); font-weight: 500; letter-spacing: 0.14em; text-transform: uppercase;
  cursor: pointer; white-space: nowrap;
}

/* Stars */
.gt-star { position: absolute; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; background: none; border: 0; color: var(--gt-ink); cursor: pointer; padding: 2px; }
.gt-star-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--gt-star); box-shadow: 0 0 10px 3px rgba(255, 244, 194, 0.55); }
.gt-star[data-new="true"] .gt-star-dot { width: 16px; height: 16px; box-shadow: 0 0 18px 6px rgba(255, 244, 194, 0.9); }
.gt-star-label { margin-top: 3px; font-size: 11px; white-space: nowrap; max-width: 110px; overflow: hidden; text-overflow: ellipsis; opacity: 0.85; }
.gt-sky { background: radial-gradient(ellipse at 50% 30%, var(--gt-sky-2), var(--gt-sky)); color: var(--gt-sky-ink); --gt-ink: var(--gt-sky-ink); --gt-ink-soft: rgba(243, 236, 226, 0.7); --gt-line: rgba(243, 236, 226, 0.2); }

/* Opening: script written onto dark green */
.gt-intro {
  position: absolute; inset: 0; z-index: 60; overflow: hidden; cursor: pointer;
  display: flex; align-items: center; justify-content: center; padding: 56px 24px 96px;
  background: var(--gt-intro-bg); color: var(--gt-intro-ink);
}
/* Panels stack in one spot: the old one is wiped away as the new one is revealed. */
.gt-intro-stack { display: grid; width: 100%; max-width: 34rem; }
.gt-intro-panel { grid-area: 1 / 1; width: 100%; display: flex; align-items: center; justify-content: center; }
.gt-written { font-size: clamp(25px, 6.6vw, 38px); line-height: 1.35; text-align: center; }
/* The film wipe, following the gust left to right. */
@keyframes gt-wipe-in { from { clip-path: inset(-20% 100% -20% 0); } to { clip-path: inset(-20% 0 -20% 0); } }
@keyframes gt-wipe-out { from { clip-path: inset(-20% 0 -20% 0); } to { clip-path: inset(-20% 0 -20% 100%); } }
.gt-fade-in { animation: gt-fade 400ms both; }
/* A gust of blowing snow: a bright haze and wind-streaked flakes, crossing
   the screen in well under a second. */
.gt-gust {
  position: absolute; top: -12%; bottom: -12%; left: 0; width: 80%; pointer-events: none; z-index: 5;
  animation-name: gt-gust; animation-timing-function: linear; animation-fill-mode: both;
}
@keyframes gt-gust { from { transform: translateX(-100%); } to { transform: translateX(125%); } }
/* A soft whiteout in the thick of it, so no letter shows between flakes. */
.gt-gust-haze {
  position: absolute; inset: 0;
  background: linear-gradient(90deg, rgba(255,255,255,0) 18%, rgba(255,255,255,0.55) 36%, rgba(255,255,255,0.92) 46%, rgba(255,255,255,0.92) 54%, rgba(255,255,255,0.55) 64%, rgba(255,255,255,0) 82%);
}
/* Flakes tumble up and down and spin as the wind carries them across. */
.gt-flake {
  position: absolute; border-radius: 50%; background: #fff; box-shadow: 0 0 4px rgba(140, 120, 100, 0.35);
  animation-name: gt-tumble; animation-timing-function: ease-in-out; animation-iteration-count: infinite; animation-direction: alternate;
}
.gt-flake-crystal { background: none; box-shadow: none; filter: drop-shadow(0 0 2px rgba(140, 120, 100, 0.45)); border-radius: 0; }
@keyframes gt-tumble {
  from { transform: translate(-6px, -10px) rotate(0deg); }
  to { transform: translate(10px, 12px) rotate(var(--spin, 180deg)); }
}
.gt-intro-skip { font-family: var(--gt-font); color: var(--gt-intro-ink); border-color: var(--gt-line); }
.gt-intro-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--gt-intro-ink); opacity: 0.3; transition: opacity 0.4s; }
.gt-intro-dot[data-on="true"] { opacity: 0.9; }
.gt-intro-hint { font-family: var(--gt-font); font-size: var(--gt-size-s); transition: opacity 0.6s; }

/* Home: a background image or logo, and two ways in */
.gt-home {
  height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  gap: 16px; padding: 16px 24px max(24px, env(safe-area-inset-bottom)); text-align: center;
  background: var(--gt-intro-bg) var(--gt-home-image, none) center / cover no-repeat; color: var(--gt-intro-ink);
}
.gt-home-tree { background: radial-gradient(ellipse at 50% 40%, var(--gt-stage), transparent 70%); }
/* The tree view grows out of the home picture (GivingTreeTemplate): hidden
   for the two frames before it starts, toolbar and key fading in around it. */
[data-growing="true"] .gt-tree-view { visibility: hidden; }
[data-growing="true"] .gt-chrome { opacity: 0; }
.gt-chrome { animation: gt-fade 500ms 250ms both; }
@media (prefers-reduced-motion: reduce) { .gt-chrome { animation: none; } }
.gt-home-actions { width: 100%; max-width: 340px; display: flex; flex-direction: column; gap: 12px; }
.gt-home .gt-btn { min-height: 56px; font-size: var(--gt-size-l); }

/* Tabs along the bottom */
.gt-tabs {
  display: grid; grid-auto-columns: 1fr; grid-auto-flow: column; height: var(--gt-tabs-h);
  border-top: 1px solid var(--gt-line); background: var(--gt-bg); padding-bottom: env(safe-area-inset-bottom);
}
.gt-tab { display: flex; align-items: center; justify-content: center; background: none; border: 0; color: var(--gt-ink-soft); font: inherit; cursor: pointer; border-top: 3px solid transparent; }
.gt-tab[aria-current="page"] { color: var(--gt-ink); font-weight: 600; border-top-color: var(--gt-accent); }

/* What we've given: stockings on a line */
.gt-given { background: var(--gt-bg); }
.gt-given-empty { padding: 48px 12px; text-align: center; font-size: var(--gt-size-l); font-family: var(--gt-font-display); opacity: 0.85; line-height: 1.4; }
.gt-stockings { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); row-gap: 18px; }
@media (min-width: 520px) { .gt-stockings { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.gt-stocking-slot { position: relative; padding: 10px 4px 0; }
.gt-stocking-slot::before { content: ""; position: absolute; left: 0; right: 0; top: 4px; height: 3px; background: var(--gt-garland); }
.gt-stocking { position: relative; display: flex; flex-direction: column; align-items: center; width: 100%; background: none; border: 0; color: inherit; cursor: pointer; padding: 0; text-align: center; }
.gt-stocking-shape { position: relative; display: block; width: 86%; max-width: 110px; }
.gt-stocking-shape svg { display: block; width: 100%; height: auto; overflow: visible; }
.gt-stocking-body { fill: var(--gt-stocking-gift); stroke: rgba(0,0,0,0.25); stroke-width: 1.5; }
.gt-stocking-shape[data-zone="volunteer"] .gt-stocking-body { fill: var(--gt-stocking-volunteer); }
.gt-stocking-shape[data-zone="cash"] .gt-stocking-body { fill: var(--gt-stocking-cash); }
.gt-stocking-cuff { fill: var(--gt-stocking-cuff); stroke: rgba(0,0,0,0.2); stroke-width: 1.5; }
.gt-stocking-loop { fill: none; stroke: var(--gt-stocking-cuff); stroke-width: 2.5; }
.gt-stocking-name {
  position: absolute; left: 8%; width: 66%; top: 7.7%; height: 20%;
  display: flex; align-items: center; justify-content: center; padding: 0 3px;
  color: #1d1d1b; font-weight: 600; font-size: 11px; line-height: 1.05; overflow: hidden; overflow-wrap: anywhere;
}
.gt-stocking-name[data-long="true"] { font-size: 9px; letter-spacing: -0.01em; }
.gt-stocking-gave, .gt-stocking-note {
  margin-top: 4px; font-size: 11px; line-height: 1.25; opacity: 0.85;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.gt-stocking-note { font-style: italic; margin-top: 2px; }
.gt-stocking-slot[data-new="true"] .gt-stocking-shape svg { filter: drop-shadow(0 0 10px rgba(255, 244, 194, 0.75)); }

/* Take-home recipes: swipeable felt-toned cards */
.gt-recipe-nav { display: flex; gap: 8px; overflow-x: auto; padding: 4px 12px 2px; max-width: var(--gt-sheet-max); margin: 0 auto; }
.gt-recipe-track {
  display: flex; align-items: flex-start; gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory;
  padding: 12px calc(50% - min(44vw, 230px)); overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch;
}
.gt-recipe-slide { flex: 0 0 min(88vw, 460px); scroll-snap-align: center; }
.gt-recipe-card {
  padding: 18px 16px; display: flex; flex-direction: column; gap: 14px;
  border-top: 6px solid var(--gt-accent); box-shadow: 0 6px 16px rgba(70,45,25,0.16);
}
.gt-recipe-slide:nth-child(4n+2) .gt-recipe-card { border-top-color: #1f6b4f; }
.gt-recipe-slide:nth-child(4n+3) .gt-recipe-card { border-top-color: #e88a1d; }
.gt-recipe-slide:nth-child(4n+4) .gt-recipe-card { border-top-color: #27448f; }
.gt-recipe-art { display: block; margin: 0 auto; width: 62%; max-width: 220px; aspect-ratio: 1; object-fit: contain; }
.gt-recipe-h { font-family: var(--gt-font-display); font-weight: 500; font-size: var(--gt-size-s); letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.75; margin-bottom: 8px; }
.gt-recipe-ings { list-style: none; padding: 0; margin: 0; border-top: 1px solid var(--gt-line); }
.gt-recipe-ings li { display: grid; grid-template-columns: 5.5em 1fr; gap: 10px; align-items: baseline; padding: 9px 0; border-bottom: 1px solid var(--gt-line); }
.gt-recipe-amt { font-weight: 600; white-space: nowrap; }
.gt-recipe-link { text-align: left; background: none; border: 0; padding: 0; color: inherit; font: inherit; cursor: pointer; text-decoration: underline; text-decoration-color: var(--gt-accent); text-underline-offset: 3px; }
.gt-recipe-tag { display: inline-block; margin-left: 6px; padding: 1px 7px; border-radius: 999px; background: var(--gt-stage-2); font-size: 11px; letter-spacing: 0.04em; text-decoration: none; vertical-align: 1px; }
.gt-recipe-list { list-style: disc; padding-left: 20px; margin: 8px 0; }
.gt-recipe-list li { padding: 2px 0; }
.gt-recipe-steps { list-style: decimal; padding-left: 22px; margin: 0; }
.gt-recipe-steps li { padding: 3px 0; line-height: 1.45; }
.gt-recipe-keep { margin-top: 10px; padding: 8px 10px; border-radius: 8px; background: var(--gt-stage); font-size: var(--gt-size-s); }
.gt-prep { border: 1px solid var(--gt-line); border-radius: var(--gt-radius); background: #fff; }
.gt-prep-head { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; min-height: 52px; background: none; border: 0; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.gt-prep-kind { display: block; font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.6; }
.gt-prep-chevron { transition: transform 0.2s; }
.gt-prep[data-open="true"] .gt-prep-chevron { transform: rotate(180deg); }
.gt-prep-body { padding: 0 12px 12px; }
.gt-recipe-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--gt-ink); opacity: 0.22; transition: opacity 0.3s; }
.gt-recipe-dot[data-on="true"] { opacity: 0.85; }

/* Counters */
.gt-counters { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; text-align: center; }
.gt-counter-n { font-family: var(--gt-font-display); font-size: var(--gt-size-l); }
.gt-counter-l { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.75; }
`;

export function GivingTreeStyles() {
  // Set as raw HTML so the server and browser render byte-identical text.
  return <style dangerouslySetInnerHTML={{ __html: CSS }} />;
}
