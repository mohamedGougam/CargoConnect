import { beforeEach, describe, expect, it } from "vitest";
import { buildPublicListing } from "@/domain/account/publish";
import { loginUser, signupUser } from "@/server/commercial/auth";
import { resetCommercialStoreForTests } from "@/server/commercial/repos";
import { findUserByEmail } from "@/server/commercial/store";
import { resetAccountStoreForTests } from "@/server/account/repository";
import {
  createEnquiry,
  createRecord,
  getOwnRecord,
  getPublicListing,
  listPublicListings,
  publishRecord,
  unpublishRecord,
} from "@/server/account/service";
async function register(accountType: "cargo-owner" | "broker" | "logistics-company", email: string) {
  const result = await signupUser({
    fullName: email.split("@")[0],
    email,
    password: "correct-horse",
    companyName: accountType === "cargo-owner" ? undefined : "Northwind",
    accountType,
  });
  if ("error" in result) throw new Error(result.error);
  return result.user;
}

describe("account marketplace", () => {
  beforeEach(async () => {
    process.env.COMMERCIAL_STORE = "memory";
    process.env.DEMO_MODE = "true";
    delete process.env.DATABASE_URL;
    delete process.env.COMMERCIAL_PERSISTENCE;
    await resetCommercialStoreForTests();
    resetAccountStoreForTests();
  });

  it("stores a password hash and rejects a mismatched account type", async () => {
    const user = await register("cargo-owner", "owner@example.com");
    const stored = await findUserByEmail(user.email);
    expect(stored?.passwordHash).toBeTruthy();
    expect(stored?.passwordHash).not.toBe("correct-horse");
    expect(stored?.passwordHash.startsWith("$2")).toBe(true);

    const mismatch = await loginUser({
      email: user.email,
      password: "correct-horse",
      accountType: "broker",
    });
    expect("error" in mismatch).toBe(true);
    if ("error" in mismatch) expect(mismatch.code).toBe("ACCOUNT_TYPE");

    const match = await loginUser({
      email: user.email,
      password: "correct-horse",
      accountType: "cargo-owner",
    });
    expect("user" in match).toBe(true);
  });

  it("keeps a shipment private until publication is confirmed", async () => {
    const owner = await register("cargo-owner", "shipper@example.com");
    const created = await createRecord({
      user: owner,
      kind: "shipment",
      title: "Coils to Alexandria",
      fields: {
        origin: "Rotterdam",
        destination: "Alexandria",
        internalNotes: "should be dropped",
      },
      internalNotes: "Do not publish the buyer name",
    });
    if ("error" in created) throw new Error(created.error);

    expect(await listPublicListings({})).toEqual([]);
    expect(await getPublicListing(created.record.id)).toBeNull();

    const published = await publishRecord({
      user: owner,
      id: created.record.id,
      keys: ["origin", "internalNotes", "partner"],
      fields: { origin: "Rotterdam", destination: "Alexandria", partner: "Hidden partner" },
    });
    if ("error" in published) throw new Error(published.error);

    expect(published.listing.disclosed.map((field) => field.key)).toEqual(["origin"]);
    expect(JSON.stringify(published.listing)).not.toContain("Do not publish");
    expect(JSON.stringify(published.listing)).not.toContain("Hidden partner");

    const visible = await listPublicListings({});
    expect(visible).toHaveLength(1);
    expect(visible[0]?.title).toBe("Coils to Alexandria");

    const { GET } = await import("@/app/api/marketplace/listings/route");
    const response = await GET(new Request("http://localhost:3000/api/marketplace/listings"));
    const body = (await response.json()) as { listings: { title: string }[] };
    expect(body.listings.map((listing) => listing.title)).toEqual(["Coils to Alexandria"]);
    expect(JSON.stringify(body)).not.toContain("Do not publish");
  });

  it("removes a listing on unpublish and keeps the private record", async () => {
    const owner = await register("broker", "broker@example.com");
    const created = await createRecord({
      user: owner,
      kind: "brokerage-service",
      title: "Eastern Med chartering",
      fields: { description: "Spot and contract chartering" },
      internalNotes: "Preferred principals",
    });
    if ("error" in created) throw new Error(created.error);
    const published = await publishRecord({
      user: owner,
      id: created.record.id,
      keys: ["description"],
    });
    if ("error" in published) throw new Error(published.error);

    const hidden = await unpublishRecord(owner.id, created.record.id);
    if ("error" in hidden) throw new Error(hidden.error);
    expect(hidden.record.publication).toBe("private");
    expect(hidden.record.internalNotes).toBe("Preferred principals");
    expect(hidden.record.title).toBe("Eastern Med chartering");
    expect(await getPublicListing(created.record.id)).toBeNull();
    expect(await getOwnRecord(owner.id, created.record.id)).toMatchObject({
      publication: "private",
      title: "Eastern Med chartering",
    });
  });

  it("hides private records from other accounts", async () => {
    const owner = await register("logistics-company", "line@example.com");
    const other = await register("broker", "other@example.com");
    const created = await createRecord({
      user: owner,
      kind: "available-capacity",
      title: "Open deck space",
      fields: { capacity: "1,200 MT" },
      internalNotes: "Internal allocation",
    });
    if ("error" in created) throw new Error(created.error);
    expect(await getOwnRecord(other.id, created.record.id)).toBeNull();

    const published = await publishRecord({
      user: owner,
      id: created.record.id,
      keys: ["capacity"],
    });
    if ("error" in published) throw new Error(published.error);
    expect(await getOwnRecord(other.id, created.record.id)).toBeNull();
    expect((await getPublicListing(created.record.id))?.disclosed[0]?.value).toBe("1,200 MT");
    expect(JSON.stringify(await getPublicListing(created.record.id))).not.toContain("Internal allocation");

    const enquiry = await createEnquiry({
      user: other,
      listingId: created.record.id,
      message: "Please advise the next sailing.",
    });
    expect(enquiry).toEqual({ ok: true });
    expect(await getOwnRecord(other.id, created.record.id)).toBeNull();
  });

  it("never publishes a private field even when it is requested", () => {
    const listing = buildPublicListing({
      id: "rec_test",
      kind: "broker-asset",
      title: "Network tanker",
      fields: {
        assetClass: "Vessel",
        availability: "Accessible through a commercial relationship",
        partner: "Private operator",
      },
      accountType: "broker",
      publisherName: "Northwind",
      keys: ["assetClass", "availability", "partner"],
      publishedAt: "2026-12-03T00:00:00.000Z",
      updatedAt: "2026-12-03T00:00:00.000Z",
    });
    expect(listing.category).toBe("vessels-capacity");
    expect(listing.disclosed.map((field) => field.key)).toEqual(["assetClass", "availability"]);
    expect(JSON.stringify(listing)).not.toContain("Private operator");
  });
});
