"use client";

// ─── The tree on the home screen ─────────────────────────────────────────────
// The same drawing as the tree view, scaled to fit the space above the two
// buttons. Not interactive: "View the Giving Tree" grows the real tree view
// out of exactly where this picture sits (see GivingTreeTemplate).

import { useEffect, useRef, useState } from "react";
import type { PublicOpportunity, PublicOrnament } from "@/lib/givingTree/types";
import { TREE_H, TREE_W, TreeArt } from "./Tree";

export default function HomeTree({ opportunities, ornaments }: { opportunities: PublicOpportunity[]; ornaments?: PublicOrnament[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const s = size.w ? Math.min(size.w / TREE_W, size.h / TREE_H) : 0;
  return (
    <div ref={box} className="gt-home-tree relative w-full flex-1 min-h-0" aria-hidden="true">
      {s > 0 && (
        <div
          className="absolute pointer-events-none"
          style={{ width: TREE_W, height: TREE_H, left: (size.w - TREE_W * s) / 2, top: (size.h - TREE_H * s) / 2, transform: `scale(${s})`, transformOrigin: "0 0" }}
        >
          <TreeArt opportunities={opportunities} ornaments={ornaments} />
        </div>
      )}
    </div>
  );
}
