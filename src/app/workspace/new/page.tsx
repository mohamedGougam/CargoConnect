import { Suspense } from "react";
import { redirect } from "next/navigation";
import { kindDef } from "@/domain/account/catalogue";
import { RecordForm } from "@/components/account/RecordForm";
import { AccountShell } from "@/components/account/shell";
import { isRecordKind } from "@/domain/account/types";
import { readSessionUser } from "@/server/commercial/auth";
import { kindAllowed } from "@/server/account/service";

export const dynamic = "force-dynamic";

export default async function NewRecordPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const user = await readSessionUser();
  if (!user) redirect("/signin?next=/workspace");
  if (!user.accountType) redirect("/account/settings");
  const { kind } = await searchParams;
  if (!isRecordKind(kind) || !kindAllowed(user.accountType, kind)) redirect("/workspace");
  const def = kindDef(kind);
  const publisherName = user.companyName?.trim() || user.fullName;

  return (
    <AccountShell user={user} title={def.action}>
      <Suspense>
        <RecordForm accountType={user.accountType} publisherName={publisherName} kind={kind} />
      </Suspense>
    </AccountShell>
  );
}
