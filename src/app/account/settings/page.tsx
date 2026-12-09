import { redirect } from "next/navigation";
import { SettingsForm } from "@/components/account/SettingsForm";
import { AccountShell } from "@/components/account/shell";
import { readSessionUser } from "@/server/commercial/auth";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await readSessionUser();
  if (!user) redirect("/signin?next=/account/settings");

  return (
    <AccountShell user={user} title="Account Settings">
      <SettingsForm email={user.email} accountType={user.accountType ?? null} />
    </AccountShell>
  );
}
