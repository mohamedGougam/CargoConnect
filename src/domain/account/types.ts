export const ACCOUNT_TYPES = ["cargo-owner", "broker", "logistics-company"] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const RECORD_KINDS = [
  "shipment",
  "recurring-requirement",
  "brokerage-service",
  "broker-asset",
  "network-capacity",
  "network-service",
  "fleet-vessel",
  "available-capacity",
  "container-availability",
  "logistics-service",
  "sailing",
] as const;

export type RecordKind = (typeof RECORD_KINDS)[number];

export const LISTING_CATEGORIES = [
  "shipment-requirements",
  "recurring-requirements",
  "brokerage-services",
  "vessels-capacity",
  "containers-equipment",
  "logistics-services",
] as const;

export type ListingCategory = (typeof LISTING_CATEGORIES)[number];

export type PublicationStatus = "private" | "published";

export const PROFILE_KEYS = [
  "country",
  "description",
  "industry",
  "cargoTypes",
  "regions",
  "services",
  "specializations",
  "coverage",
  "ports",
  "routes",
] as const;

export type ProfileKey = (typeof PROFILE_KEYS)[number];

export type AccountProfile = Record<ProfileKey, string>;

export interface DisclosedField {
  key: string;
  label: string;
  value: string;
}

/** Exactly the information confirmed for public view. */
export interface PublicListing {
  id: string;
  kind: RecordKind;
  category: ListingCategory;
  title: string;
  publisherName: string;
  accountType: AccountType;
  disclosed: DisclosedField[];
  publishedAt: string;
  updatedAt: string;
}

export interface AccountRecord {
  id: string;
  ownerId: string;
  kind: RecordKind;
  title: string;
  fields: Record<string, string>;
  /** Never eligible for publication. */
  internalNotes: string;
  publication: PublicationStatus;
  publicListing: PublicListing | null;
  createdAt: string;
  updatedAt: string;
}

export interface AccountEnquiry {
  id: string;
  listingId: string;
  fromUserId: string;
  fromName: string;
  toUserId: string;
  message: string;
  createdAt: string;
}

export function isAccountType(value: unknown): value is AccountType {
  return ACCOUNT_TYPES.some((type) => type === value);
}

export function isRecordKind(value: unknown): value is RecordKind {
  return RECORD_KINDS.some((kind) => kind === value);
}

export function isListingCategory(value: unknown): value is ListingCategory {
  return LISTING_CATEGORIES.some((category) => category === value);
}

export function emptyProfile(): AccountProfile {
  return {
    country: "",
    description: "",
    industry: "",
    cargoTypes: "",
    regions: "",
    services: "",
    specializations: "",
    coverage: "",
    ports: "",
    routes: "",
  };
}

export function sanitizeProfile(input: unknown): AccountProfile {
  const profile = emptyProfile();
  if (!input || typeof input !== "object") return profile;
  const source = input as Record<string, unknown>;
  for (const key of PROFILE_KEYS) {
    const value = source[key];
    if (typeof value === "string") profile[key] = value.trim().slice(0, 2000);
  }
  return profile;
}
