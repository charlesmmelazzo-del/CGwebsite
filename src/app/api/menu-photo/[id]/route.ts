import { NextRequest, NextResponse } from "next/server";
import { getCocktailPhoto } from "@/lib/barmenu/feed";

/**
 * Website menus: the bar's photo of a cocktail on the menu, from the Bible (Passport photos), served from the site so
 * the Bible's key never reaches a browser. ?v= changes when the photo changes, so it can be cached for a long time.
 * ?size=thumb for the small one.
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const size = req.nextUrl.searchParams.get("size") === "thumb" ? "thumb" : "full";
  try {
    const photo = await getCocktailPhoto(id, size);
    if (!photo) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const versioned = !!req.nextUrl.searchParams.get("v");
    return new NextResponse(photo.body, {
      headers: {
        "Content-Type": photo.type,
        "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
