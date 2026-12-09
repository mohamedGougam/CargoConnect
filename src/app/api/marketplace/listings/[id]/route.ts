import { NextResponse } from "next/server";
import { fail } from "@/server/account/http";
import { getPublicListing } from "@/server/account/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const listing = await getPublicListing(id);
  if (!listing) return fail("Listing not found.", 404);
  return NextResponse.json({ listing });
}
