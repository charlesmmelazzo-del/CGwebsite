import "server-only";
import { cached, bibleUrl } from "./cache";
import { sanitizeFeed, type BarFeed } from "./compose";
import { sanitizeChapters, type BibleChapter, type BibleTestament, sanitizeTestaments } from "./bible";

const TIMEOUT_MS = 6_000;

/**
 * The Toast menus (every night) with the Bible's printed-menu words on each cocktail: GET /api/website-public/menu
 * (the website server's key). Groups and items hidden in Toast come marked hidden; only a section with a launch date
 * (coming soon) ever shows them.
 */
export function getBarFeed(opts: { force?: boolean } = {}): Promise<BarFeed | null> {
  return cached("toast-feed", async () => {
    const res = await keyed("/menu");
    if (!res.ok) throw new Error(`Bible answered ${res.status}`);
    return res.json();
  }, sanitizeFeed, opts);
}

async function keyed(path: string): Promise<Response> {
  const key = process.env.PASSPORT_SYNC_KEY;
  if (!key) throw new Error("PASSPORT_SYNC_KEY is not set");
  return fetch(`${bibleUrl()}/api/website-public${path}`, { headers: { Authorization: `Bearer ${key}`, Accept: "*/*" }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
}

/** Testament chapters with their cocktails (name, tag line, flavor, ingredients, notable notes, price, photo). */
export async function getChapters(ids: number[], opts: { force?: boolean } = {}): Promise<BibleChapter[]> {
  const clean = Array.from(new Set(ids.filter((n) => Number.isInteger(n) && n > 0))).sort((a, b) => a - b);
  if (!clean.length) return [];
  const out = await cached(`chapters:${clean.join(",")}`, async () => {
    const res = await keyed(`/chapters?ids=${clean.join(",")}`);
    if (!res.ok) throw new Error(`Bible answered ${res.status}`);
    return res.json();
  }, sanitizeChapters, opts);
  return out ?? [];
}

/** Every testament and its chapters, for the admin's picker (not cached: the admin wants it fresh). */
export async function getTestaments(): Promise<BibleTestament[]> {
  const res = await keyed("/testaments");
  if (!res.ok) throw new Error(`Bible answered ${res.status}`);
  return sanitizeTestaments(await res.json()) ?? [];
}

/** The bar's photo of a cocktail (bytes and type), or null. */
export async function getCocktailPhoto(id: number, size: "full" | "thumb"): Promise<{ body: ArrayBuffer; type: string } | null> {
  const res = await keyed(`/cocktail-photo/${id}/${size}`);
  if (!res.ok) return null;
  const type = res.headers.get("content-type") || "image/jpeg";
  if (!/^image\/(jpeg|png|webp)/.test(type)) return null;
  return { body: await res.arrayBuffer(), type };
}
