// Common Good website's background helper: shows the notifications an admin
// sends from /admin/notifications, and opens the right page when one is tapped.
//
// It has NO fetch handler: no caching and no offline pages, so it never changes
// how any page loads. Passport keeps its own helper (/passport/sw.js), which
// wins on /passport pages because its scope is more specific.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const ICON = "/icons/icon-192.png";
const BADGE = "/icons/badge-96.png";

/** Only a page on this site; anything else opens the homepage. */
function safeUrl(u) {
  return typeof u === "string" && /^\/[A-Za-z0-9/_?=&.%#-]*$/.test(u) && !u.startsWith("//") && !u.includes("..") ? u : "/";
}

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === "string" && data.title ? data.title.slice(0, 80) : "Common Good";
  const options = {
    body: typeof data.body === "string" ? data.body.slice(0, 200) : "",
    icon: ICON,
    badge: BADGE,
    data: { url: safeUrl(data.url), id: typeof data.id === "string" ? data.id : "" },
  };
  // Android and desktop Chrome show the big picture; iPhones show the icon only.
  if (typeof data.image === "string" && /^https:\/\//.test(data.image)) options.image = data.image;
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const d = event.notification.data || {};
  const url = safeUrl(d.url);
  event.waitUntil((async () => {
    if (d.id) {
      try {
        await fetch("/api/push/click", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: d.id }),
          keepalive: true,
        });
      } catch { /* counting a tap is best effort */ }
    }
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      try {
        if (new URL(c.url).origin === self.location.origin && "navigate" in c) {
          await c.focus();
          await c.navigate(url);
          return;
        }
      } catch { /* fall through and open a new window */ }
    }
    return self.clients.openWindow(url);
  })());
});
