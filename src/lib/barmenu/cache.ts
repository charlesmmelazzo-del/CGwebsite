import "server-only";
import { createHash } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase";

/**
 * Website menus: read something from the Bible at most every 10 minutes per server, and keep the last good copy, first
 * in memory and then in Supabase (website_menu_cache, written only when it changes), so the menu page never goes blank
 * because the Bible can't be reached — the same promise as the coffee page (src/lib/coffee/feed.ts).
 */
export const REFRESH_MS = 10 * 60 * 1000;
const RETRY_MS = 60 * 1000;

interface Held<T> { data: T | null; at: number; hash: string }
const held = new Map<string, Held<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const hashOf = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");

async function fromSaved<T>(key: string, clean: (raw: unknown) => T | null): Promise<{ data: T; hash: string } | null> {
  try {
    const { data } = await getSupabaseAdmin().from("website_menu_cache").select("data, hash").eq("key", key).maybeSingle();
    const v = clean(data?.data);
    return v ? { data: v, hash: String(data?.hash ?? hashOf(v)) } : null;
  } catch {
    return null;
  }
}
async function save(key: string, data: unknown, hash: string) {
  try {
    await getSupabaseAdmin().from("website_menu_cache").upsert({ key, data, hash, saved_at: new Date().toISOString() }, { onConflict: "key" });
  } catch (e) {
    console.error(`[menu] saving the last good ${key} failed:`, e instanceof Error ? e.message : e);
  }
}

/** The value for key: fresh from load() when older than 10 minutes (or force), else the copy held. */
export async function cached<T>(key: string, load: () => Promise<unknown>, clean: (raw: unknown) => T | null, { force = false } = {}): Promise<T | null> {
  const h = held.get(key) as Held<T> | undefined;
  if (!force && h && Date.now() - h.at < REFRESH_MS) return h.data;
  if (!inflight.has(key)) {
    inflight.set(key, (async () => {
      try {
        const v = clean(await load());
        if (!v) throw new Error("not what was expected");
        const hash = hashOf(v);
        const prev = held.get(key);
        if (!prev || prev.hash !== hash) {
          const saved = prev ? null : await fromSaved(key, clean);
          if (!saved || saved.hash !== hash) await save(key, v, hash);
        }
        held.set(key, { data: v, at: Date.now(), hash });
      } catch (e) {
        console.error(`[menu] reading ${key} from the Bible failed:`, e instanceof Error ? e.message : e);
        const prev = held.get(key);
        if (prev?.data) held.set(key, { ...prev, at: Date.now() - REFRESH_MS + RETRY_MS });
        else {
          const saved = await fromSaved(key, clean);
          held.set(key, { data: saved?.data ?? null, hash: saved?.hash ?? "", at: Date.now() - REFRESH_MS + RETRY_MS });
        }
      }
    })().finally(() => inflight.delete(key)));
  }
  await inflight.get(key);
  return (held.get(key) as Held<T> | undefined)?.data ?? null;
}

export function bibleUrl(): string {
  return (process.env.BIBLE_API_URL || "https://cgbible.com").replace(/\/+$/, "");
}
