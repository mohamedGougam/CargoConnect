import Link from "next/link";
import { notFound } from "next/navigation";
import { ACCOUNT_TYPE_LABEL, CATEGORY_LABEL } from "@/domain/account/catalogue";
import { EnquiryForm } from "@/components/account/EnquiryForm";
import { AccountShell, Panel } from "@/components/account/shell";
import { readSessionUser } from "@/server/commercial/auth";
import { getPublicListing } from "@/server/account/service";

export const dynamic = "force-dynamic";

export default async function ListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await readSessionUser();
  const { id } = await params;
  const listing = await getPublicListing(id);
  if (!listing) notFound();

  return (
    <AccountShell user={user} title={listing.title}>
      <Panel>
        <p className="text-xs uppercase tracking-wide" style={{ color: "var(--cc-muted, #94a3b8)" }}>
          {CATEGORY_LABEL[listing.category]} · {ACCOUNT_TYPE_LABEL[listing.accountType]}
        </p>
        <p className="mt-2 text-sm" style={{ color: "var(--cc-title, #fff)" }}>
          {listing.publisherName}
        </p>
        {listing.disclosed.length === 0 ? (
          <p className="mt-4 text-sm" style={{ color: "var(--cc-muted, #94a3b8)" }}>
            The publisher shared this listing without additional details.
          </p>
        ) : (
          <dl className="mt-4 grid gap-3">
            {listing.disclosed.map((field) => (
              <div key={field.key}>
                <dt className="text-xs" style={{ color: "var(--cc-muted, #94a3b8)" }}>
                  {field.label}
                </dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm">{field.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="mt-6">
          <EnquiryForm listingId={listing.id} signedIn={Boolean(user)} />
        </div>
        <Link href="/marketplace" className="cc-nav-chip mt-6 inline-flex">
          Back to marketplace
        </Link>
      </Panel>
    </AccountShell>
  );
}
