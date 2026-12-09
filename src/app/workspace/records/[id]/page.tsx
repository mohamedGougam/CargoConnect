import { Suspense } from "react";
import { redirect } from "next/navigation";
import { kindDef } from "@/domain/account/catalogue";
import { RecordForm } from "@/components/account/RecordForm";
import { AccountShell } from "@/components/account/shell";
import { readSessionUser } from "@/server/commercial/auth";
import { getOwnRecord, listOwnEnquiries } from "@/server/account/service";

export const dynamic = "force-dynamic";

export default async function RecordPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await readSessionUser();
  if (!user) redirect("/signin?next=/workspace");
  if (!user.accountType) redirect("/account/settings");
  const { id } = await params;
  const record = await getOwnRecord(user.id, id);
  if (!record) redirect("/workspace");
  const enquiries = await listOwnEnquiries(user.id, id);

  return (
    <AccountShell user={user} title={kindDef(record.kind).noun}>
      <Suspense>
        <RecordForm
          key={record.updatedAt}
          accountType={user.accountType}
          publisherName={record.publicListing?.publisherName || user.companyName || user.fullName}
          kind={record.kind}
          record={record}
          enquiries={enquiries}
        />
      </Suspense>
    </AccountShell>
  );
}
