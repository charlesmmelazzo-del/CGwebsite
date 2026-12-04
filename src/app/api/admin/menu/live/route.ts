import { NextRequest, NextResponse } from "next/server";
import { getBarFeed, getChapters, getTestaments } from "@/lib/barmenu/feed";

/**
 * Website admin (Menu): what the Bible has, fresh, for building chapters.
 *   ?toast=1         the Toast menus feed (menus → sections → items)
 *   ?testaments=1    every testament and its chapters
 *   ?chapters=1,2    those chapters with their cocktails
 * Behind the admin sign-in (middleware.ts guards /api/admin).
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  try {
    if (q.get("toast")) return NextResponse.json({ feed: await getBarFeed({ force: true }) });
    if (q.get("testaments")) return NextResponse.json({ testaments: await getTestaments() });
    const ids = (q.get("chapters") || "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (ids.length) return NextResponse.json({ chapters: await getChapters(ids, { force: true }) });
    return NextResponse.json({ error: "Ask for toast, testaments or chapters" }, { status: 400 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[GET /api/admin/menu/live]", msg);
    return NextResponse.json({ error: `Couldn't reach the Bible (${msg})` }, { status: 502 });
  }
}
