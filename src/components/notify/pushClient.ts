"use client";

/**
 * Website notifications, the browser's side. The site's helper (public/sw.js)
 * is registered with scope "/" only when a guest taps "Turn on notifications";
 * the browser's own permission box only ever opens from that tap.
 */

export type NotifyState =
  | "unsupported"   // this browser can't do web push at all
  | "needs-install" // iPhone/iPad in a browser tab: Add to Home Screen first
  | "in-app"        // iPhone inside Instagram/Facebook etc.: open in Safari first
  | "blocked"       // the guest said no in the browser's box
  | "on"
  | "off";

const SW_URL = "/sw.js";
const ON_KEY = "cg-notify-on";

export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return false;
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
export function standalone(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}
function inAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Instagram|FBAN|FBAV|FB_IAB|Line\/|Snapchat|TikTok|Twitter/i.test(navigator.userAgent);
}
function supported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}
export function platform(): string {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/iphone/i.test(ua)) return "iPhone";
  if (isIos()) return "iPad";
  if (/android/i.test(ua)) return "Android";
  if (/mac os x|macintosh/i.test(ua)) return "Mac";
  if (/windows/i.test(ua)) return "Windows";
  return "Other";
}

function keyBytes(base64url: string): Uint8Array {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function remember(on: boolean) {
  try { if (on) localStorage.setItem(ON_KEY, "1"); else localStorage.removeItem(ON_KEY); } catch { /* storage blocked */ }
}

async function existingSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  // Only our own helper counts (Passport's lives at /passport).
  if (!reg || !reg.active?.scriptURL.endsWith(SW_URL)) return null;
  return reg.pushManager.getSubscription();
}

async function send(sub: PushSubscription, tester?: boolean): Promise<boolean> {
  const res = await fetch(tester ? "/api/admin/notifications/devices" : "/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: sub.toJSON(), platform: platform() }),
  });
  return res.ok;
}

/** Where this device stands, without asking the guest anything. */
export async function notifyState(): Promise<NotifyState> {
  if (isIos() && !standalone()) return inAppBrowser() ? "in-app" : "needs-install";
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  try {
    const sub = await existingSubscription();
    if (!sub) return "off";
    // Refresh it on the server now and then (it may have been cleared as gone).
    if (Math.random() < 0.2) send(sub).catch(() => {});
    remember(true);
    return "on";
  } catch {
    return "off";
  }
}

/** Turn notifications on for this device. Only call this from a tap on our own button. */
export async function turnOn(opts: { tester?: boolean } = {}): Promise<{ state: NotifyState; error?: string }> {
  if (isIos() && !standalone()) return { state: inAppBrowser() ? "in-app" : "needs-install" };
  if (!supported()) return { state: "unsupported" };
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { state: permission === "denied" ? "blocked" : "off" };
  try {
    const keyRes = await fetch("/api/push/key", { cache: "no-store" });
    const { publicKey } = (await keyRes.json()) as { publicKey?: string };
    if (!publicKey) return { state: "off", error: "Notifications aren't available right now. Please try again later." };
    const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register(SW_URL, { scope: "/" }));
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource });
    if (!(await send(sub, opts.tester))) return { state: "off", error: "Couldn't turn notifications on. Please try again." };
    remember(true);
    return { state: "on" };
  } catch {
    return { state: "off", error: "This browser couldn't turn notifications on. Please try again." };
  }
}

export async function turnOff(): Promise<void> {
  try {
    const sub = supported() ? await existingSubscription() : null;
    if (sub) {
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      });
      await sub.unsubscribe().catch(() => false);
    }
  } finally {
    remember(false);
  }
}

/** Open the prompt from anywhere (e.g. the footer's "Get notified" link). */
export const OPEN_EVENT = "cg:notify-open";
export function openNotifyPrompt() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}
