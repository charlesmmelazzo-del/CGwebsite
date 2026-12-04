// ─── Ornament icons: what kind of giving an ornament is ─────────────────────
// Simple line drawings, so they read on a small felt ball and in the key.

import type { OppType } from "@/lib/givingTree/types";

export function TypeIcon({ type, size = 24, className }: { type: OppType; size?: number; className?: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
      {type === "gift" && (
        <g {...common}>
          {/* A wrapped present with a bow. */}
          <rect x="4" y="10" width="16" height="10" rx="1" />
          <rect x="3" y="7" width="18" height="3" rx="0.8" />
          <path d="M12 7v13" />
          <path d="M12 7c-1.5-3.2-5.2-3.4-5.2-1.2C6.8 7 9.5 7 12 7z" />
          <path d="M12 7c1.5-3.2 5.2-3.4 5.2-1.2C17.2 7 14.5 7 12 7z" />
        </g>
      )}
      {type === "cash" && (
        <g {...common}>
          {/* A dollar bill. */}
          <rect x="2.5" y="6.5" width="19" height="11" rx="1.5" />
          <circle cx="12" cy="12" r="2.6" />
          <path d="M6 10v4M18 10v4" />
        </g>
      )}
      {type === "volunteer" && (
        <g {...common}>
          {/* A heart: giving your time. */}
          <path d="M12 19.5s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.2-7 9.6-7 9.6z" />
        </g>
      )}
    </svg>
  );
}
