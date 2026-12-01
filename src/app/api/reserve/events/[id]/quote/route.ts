import { NextResponse, type NextRequest } from "next/server";
import { getPaidQuote } from "@/lib/reserve/bible";
import { guard, fromError, notFound, readJson, bad, intParam } from "@/lib/reserve/route";
import { isWebsiteEventId } from "@/lib/reserve/format";

export const dynamic = "force-dynamic";

const ID_MAX = Number.MAX_SAFE_INTEGER;

/**
 * POST /api/reserve/events/:websiteEventId/quote — the exact lines a paid
 * booking would cost (tickets, add-on fee, sales tax, total), worked out by the
 * Bible. The browser sends only the choice, never an amount.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const stop = await guard(req, "read");
  if (stop) return stop;
  if (!isWebsiteEventId(params.id)) return notFound();
  const body = await readJson(req);

  const seating_id = intParam(body.seating_id, 1, ID_MAX);
  const package_id = body.package_id == null ? null : intParam(body.package_id, 1, ID_MAX);
  const kind = body.kind === "ga" || body.kind === "table" ? body.kind : null;
  const table_id = body.table_id == null ? null : intParam(body.table_id, 1, ID_MAX);
  const party_size = intParam(body.party_size, 1, 100);

  if (seating_id === null) return bad("Pick a seating.");
  if (body.package_id != null && package_id === null) return bad("Pick a package.");
  if (!kind) return bad("Pick general admission or a table.");
  if (kind === "table" && table_id === null) return bad("Pick a table.");
  if (party_size === null) return bad("Pick how many guests.");

  try {
    return NextResponse.json(
      await getPaidQuote(params.id, {
        seating_id,
        ...(package_id ? { package_id } : {}),
        kind,
        ...(kind === "table" ? { table_id } : {}),
        party_size,
      }),
    );
  } catch (e) {
    return fromError(e, { req, bucket: "read" });
  }
}
