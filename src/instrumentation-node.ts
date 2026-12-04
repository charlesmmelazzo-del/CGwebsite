/**
 * The one-minute timer that sends any website notification an admin SCHEDULED
 * on /admin/notifications once its time comes (src/lib/push.ts). Nothing else
 * is ever sent automatically. Production only.
 */
import { sendDueNotifications } from "@/lib/push";

const g = globalThis as unknown as { __cgPushTimer?: boolean };
if (process.env.NODE_ENV === "production" && !g.__cgPushTimer) {
  g.__cgPushTimer = true;
  const tick = () => { sendDueNotifications().catch((e) => console.error("[push] timer", e)); };
  setTimeout(tick, 15_000);
  setInterval(tick, 60_000);
}
