import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/account/ProfileForm";
import { AccountShell } from "@/components/account/shell";
import { readSessionUser } from "@/server/commercial/auth";
import { readProfile } from "@/server/account/service";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await readSessionUser();
  if (!user) redirect("/signin?next=/account");
  const profile = await readProfile(user.id);
  if (!profile) redirect("/signin?next=/account");
  if (!profile.user.accountType) redirect("/account/settings");

  return (
    <AccountShell
      user={profile.user}
      title="My Profile"
      lede="Add the business details you want on your account. This information stays private."
    >
      <ProfileForm
        accountType={profile.user.accountType}
        fullName={profile.user.fullName}
        companyName={profile.user.companyName ?? ""}
        phone={profile.user.phone ?? ""}
        profile={profile.profile}
      />
    </AccountShell>
  );
}
