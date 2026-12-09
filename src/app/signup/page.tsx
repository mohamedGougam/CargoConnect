import { Suspense } from "react";
import { AccountShell } from "@/components/account/shell";
import { SignUpFlow } from "@/components/account/AuthFlows";

export const dynamic = "force-dynamic";

export default function SignUpPage() {
  return (
    <AccountShell user={null} title="Create your account" lede="Choose how you use CargoConnect. You can complete the rest of your profile after registration.">
      <Suspense>
        <SignUpFlow />
      </Suspense>
    </AccountShell>
  );
}
