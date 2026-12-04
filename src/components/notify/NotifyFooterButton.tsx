"use client";

import { Bell } from "lucide-react";
import { openNotifyPrompt } from "./pushClient";

/** The footer's "Get notified" pill: brings the notifications card back any time. */
export default function NotifyFooterButton({ color, borderColor }: { color: string; borderColor: string }) {
  return (
    <button
      type="button"
      onClick={openNotifyPrompt}
      style={{ color, borderColor }}
      className="inline-flex items-center gap-1.5 px-4 py-2 border rounded-full text-[10px] tracking-[0.2em] uppercase hover:opacity-70 transition-opacity"
    >
      <Bell size={11} strokeWidth={1.5} />
      Get notified
    </button>
  );
}
