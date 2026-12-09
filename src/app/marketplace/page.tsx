import Link from "next/link";
import { ACCOUNT_TYPE_LABEL, CATEGORY_LABEL } from "@/domain/account/catalogue";
import { LISTING_CATEGORIES, isListingCategory } from "@/domain/account/types";
import { AccountShell, EmptyState } from "@/components/account/shell";
import { readSessionUser } from "@/server/commercial/auth";
import { listPublicListings } from "@/server/account/service";

export const dynamic = "force-dynamic";

export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const user = await readSessionUser();
  const params = await searchParams;
  const category = isListingCategory(params.category) ? params.category : "";
  const listings = await listPublicListings({ q: params.q ?? "", category });

  return (
    <AccountShell
      user={user}
      title="Marketplace"
      lede="Listings appear here only after someone chooses to publish them."
    >
      <form className="mb-8 flex flex-wrap items-end gap-3" method="get">
        <label className="grid gap-1 text-sm">
          Search
          <input className="cc-input min-w-56" name="q" defaultValue={params.q ?? ""} />
        </label>
        <label className="grid gap-1 text-sm">
          Category
          <select className="cc-input" name="category" defaultValue={category}>
            <option value="">All categories</option>
            {LISTING_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {CATEGORY_LABEL[item]}
              </option>
            ))}
          </select>
        </label>
        <button className="cc-btn-secondary px-4 py-2" type="submit">
          Search
        </button>
      </form>
      {listings.length === 0 ? (
        <EmptyState title="No listings have been published yet." />
      ) : (
        <ul className="grid gap-3">
          {listings.map((listing) => (
            <li key={listing.id}>
              <Link
                href={`/marketplace/${listing.id}`}
                className="block rounded-2xl border px-4 py-4"
                style={{
                  borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
                  background: "var(--cc-panel, rgba(12,20,32,0.72))",
                }}
              >
                <span className="text-xs uppercase tracking-wide" style={{ color: "var(--cc-muted, #94a3b8)" }}>
                  {CATEGORY_LABEL[listing.category]} · {ACCOUNT_TYPE_LABEL[listing.accountType]}
                </span>
                <span className="mt-1 block text-lg" style={{ color: "var(--cc-title, #fff)" }}>
                  {listing.title}
                </span>
                <span className="mt-1 block text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
                  {listing.publisherName}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AccountShell>
  );
}
