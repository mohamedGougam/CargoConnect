import { Suspense } from "react";
import { AccountShell } from "@/components/account/shell";
import { SignInFlow } from "@/components/account/AuthFlows";

export const dynamic = "force-dynamic";

export default function SignInPage() {
  return (
    <AccountShell
      user={null}
      title="Sign in"
      lede="Choose the account type you registered with, then sign in with your email and password."
    >
      <Suspense>
        <SignInFlow />
      </Suspense>
    </AccountShell>
  );
}
