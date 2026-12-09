import { NextResponse } from "next/server";
import { listPublicListings } from "@/server/account/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const listings = await listPublicListings({
    q: url.searchParams.get("q") ?? "",
    category: url.searchParams.get("category") ?? "",
  });
  return NextResponse.json({ listings });
}
