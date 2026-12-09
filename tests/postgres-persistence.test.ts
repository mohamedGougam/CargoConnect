import { afterAll, describe, expect, it } from "vitest";
import type { AccountType, RecordKind } from "@/domain/account/types";
import { signupUser, loginUser } from "@/server/commercial/auth";
import { closeDb } from "@/server/db/client";
import { clearRepositoryCache } from "@/server/commercial/repos";
import {
  createRecord,
  publishRecord,
  unpublishRecord,
  updateProfile,
  listOwnRecords,
  listPublicListings,
} from "@/server/account/service";

/**
 * Isolated PostgreSQL check. Skipped unless PERSISTENCE_TEST_DATABASE_URL points
 * at a disposable database. It never uses the Render database.
 */
const databaseUrl = process.env.PERSISTENCE_TEST_DATABASE_URL?.trim();
const cases: Array<{ accountType: AccountType; kind: RecordKind; field: string }> = [
  { accountType: "cargo-owner", kind: "shipment", field: "origin" },
  { accountType: "broker", kind: "brokerage-service", field: "description" },
  { accountType: "logistics-company", kind: "logistics-service", field: "description" },
];

describe.skipIf(!databaseUrl)("PostgreSQL account persistence", () => {
  afterAll(async () => {
    await closeDb();
  });

  it.each(cases)(
    "keeps $accountType records across restarts",
    async ({ accountType, kind, field }) => {
      process.env.COMMERCIAL_STORE = "postgres";
      process.env.DATABASE_URL = databaseUrl;
      clearRepositoryCache();

      const email = `${accountType}.${Date.now()}@persistence.example`;
      const password = "persist-pass-1";
      const signed = await signupUser({
        fullName: `${accountType} owner`,
        email,
        password,
        companyName: `${accountType} company`,
        accountType,
      });
      if ("error" in signed) throw new Error(signed.error);

      const profile = await updateProfile(signed.user.id, {
        fullName: `${accountType} owner`,
        companyName: `${accountType} company`,
        phone: "+30 210 000 0000",
        profile: { country: "Greece", description: "Persistent profile" },
      });
      if ("error" in profile) throw new Error(profile.error);

      const created = await createRecord({
        user: profile.user,
        kind,
        title: `${accountType} private record`,
        fields: { [field]: "Rotterdam" },
        internalNotes: "private note that stays with the owner",
      });
      if ("error" in created) throw new Error(created.error);

      const published = await publishRecord({
        user: profile.user,
        id: created.record.id,
        keys: [field],
      });
      if ("error" in published) throw new Error(published.error);

      await restart();

      const again = await loginUser({ email, password });
      if ("error" in again) throw new Error(again.error);
      expect(again.user.accountType).toBe(accountType);
      expect(again.user.companyName).toBe(`${accountType} company`);

      const own = await listOwnRecords(again.user.id);
      expect(own).toHaveLength(1);
      expect(own[0]?.publication).toBe("published");
      expect(own[0]?.internalNotes).toBe("private note that stays with the owner");
      expect(own[0]?.publicListing?.disclosed.map((item) => item.key)).toEqual([field]);

      const listings = await listPublicListings({});
      expect(listings.some((item) => item.id === created.record.id)).toBe(true);
      expect(JSON.stringify(listings)).not.toContain("private note");

      const hidden = await unpublishRecord(again.user.id, created.record.id);
      if ("error" in hidden) throw new Error(hidden.error);

      await restart();

      const after = await listOwnRecords(again.user.id);
      expect(after[0]?.publication).toBe("private");
      expect(after[0]?.publicListing).toBeNull();
      const stillPublic = await listPublicListings({});
      expect(stillPublic.some((item) => item.id === created.record.id)).toBe(false);
    },
  );
});

async function restart(): Promise<void> {
  clearRepositoryCache();
  await closeDb();
  clearRepositoryCache();
}
