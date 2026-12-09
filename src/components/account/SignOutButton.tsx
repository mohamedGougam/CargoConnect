"use client";

import { useRouter } from "next/navigation";

export function SignOutButton({ className = "cc-nav-chip" }: { className?: string }) {
  const router = useRouter();

  async function signOut() {
    await fetch("/api/auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    router.refresh();
    window.location.reload();
  }

  return (
    <button type="button" className={className} onClick={() => void signOut()}>
      Sign Out
    </button>
  );
}
