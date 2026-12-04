/**
 * Makes the website installable to a phone's home screen as "Common Good".
 * On iPhone this is what lets guests get notifications: Apple only allows web
 * notifications for a site added to the Home Screen (iOS 16.4+).
 * Passport has its own manifest (src/app/passport/manifest.webmanifest) scoped to /passport.
 * Icons: public/icons/, made by scripts/site-icons.py from the owner's logo.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response(
    JSON.stringify({
      name: "Common Good Cocktail House",
      short_name: "Common Good",
      id: "/",
      start_url: "/?source=homescreen",
      scope: "/",
      display: "standalone",
      background_color: "#1A1F17",
      theme_color: "#1A1F17",
      icons: [
        { src: "/icons/icon-192.png?v=1", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/icon-512.png?v=1", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icons/icon-maskable-512.png?v=1", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    }),
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } },
  );
}
