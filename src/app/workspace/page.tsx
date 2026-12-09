import Link from "next/link";
import { redirect } from "next/navigation";
import { kindDef, kindsFor } from "@/domain/account/catalogue";
import { AccountShell, EmptyState } from "@/components/account/shell";
import { readSessionUser } from "@/server/commercial/auth";
import { listOwnRecords } from "@/server/account/service";

export const dynamic = "force-dynamic";

export default async function WorkspacePage() {
  const user = await readSessionUser();
  if (!user) redirect("/signin?next=/workspace");
  if (!user.accountType) redirect("/account/settings");
  const records = await listOwnRecords(user.id);
  const actions = kindsFor(user.accountType);

  return (
    <AccountShell
      user={user}
      title="My Workspace"
      lede="Records you create stay private until you choose to share them in the marketplace."
    >
      <div className="mb-8 flex flex-wrap gap-2">
        {actions.map((action) => (
          <Link
            key={action.kind}
            href={`/workspace/new?kind=${action.kind}`}
            className="cc-btn-secondary px-3 py-2 text-sm"
          >
            {action.action}
          </Link>
        ))}
      </div>
      {records.length === 0 ? (
        <EmptyState
          title="Your workspace is empty."
          body="Create a record when you are ready. Nothing is published until you confirm it."
        />
      ) : (
        <ul className="grid gap-3">
          {records.map((record) => (
            <li key={record.id}>
              <Link
                href={`/workspace/records/${record.id}`}
                className="block rounded-2xl border px-4 py-4"
                style={{
                  borderColor: "var(--cc-chrome-border, rgba(255,255,255,0.12))",
                  background: "var(--cc-panel, rgba(12,20,32,0.72))",
                }}
              >
                <span className="text-xs uppercase tracking-wide" style={{ color: "var(--cc-muted, #94a3b8)" }}>
                  {kindDef(record.kind).noun} · {record.publication === "published" ? "Published" : "Private"}
                </span>
                <span className="mt-1 block text-lg" style={{ color: "var(--cc-title, #fff)" }}>
                  {record.title}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AccountShell>
  );
}
