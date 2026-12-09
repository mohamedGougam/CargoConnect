import { ACCOUNT_TYPE_LABEL, kindDef, kindsFor } from "@/domain/account/catalogue";
import { buildPublicListing, sanitizeFields } from "@/domain/account/publish";
import {
  emptyProfile,
  isAccountType,
  isListingCategory,
  sanitizeProfile,
  type AccountEnquiry,
  type AccountProfile,
  type AccountRecord,
  type AccountType,
  type PublicListing,
  type RecordKind,
} from "@/domain/account/types";
import type { SessionUser } from "@/server/commercial/auth";
import { hashPassword, verifyPassword } from "@/server/commercial/auth";
import { newId } from "@/server/commercial/repos/memory";
import {
  findUserById,
  updateUser,
  updateUserPassword,
} from "@/server/commercial/store";
import { getAccountRepository } from "./repository";

export interface ProfileInput {
  fullName?: string;
  companyName?: string;
  phone?: string;
  profile?: unknown;
  accountType?: unknown;
}

function publisherName(user: { fullName: string; companyName?: string | null }): string {
  return user.companyName?.trim() || user.fullName.trim();
}

function cleanTitle(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 160) : "";
}

function cleanNotes(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 4000) : "";
}

export async function listOwnRecords(userId: string): Promise<AccountRecord[]> {
  return getAccountRepository().listForOwner(userId);
}

export async function getOwnRecord(
  userId: string,
  id: string,
): Promise<AccountRecord | null> {
  const record = await getAccountRepository().getById(id);
  if (!record || record.ownerId !== userId) return null;
  return record;
}

export async function listOwnEnquiries(
  userId: string,
  listingId: string,
): Promise<AccountEnquiry[]> {
  const record = await getOwnRecord(userId, listingId);
  if (!record) return [];
  return getAccountRepository().listEnquiries(userId, listingId);
}

export function kindAllowed(accountType: AccountType, kind: RecordKind): boolean {
  return kindsFor(accountType).some((def) => def.kind === kind);
}

export async function createRecord(input: {
  user: SessionUser;
  kind: RecordKind;
  title: unknown;
  fields: unknown;
  internalNotes: unknown;
}): Promise<{ record: AccountRecord } | { error: string }> {
  if (!input.user.accountType) return { error: "Choose an account type before creating records." };
  if (!kindAllowed(input.user.accountType, input.kind)) {
    return { error: "That record is not available for this account." };
  }
  const title = cleanTitle(input.title);
  if (title.length < 2) return { error: "Add a short title." };
  const now = new Date().toISOString();
  const record: AccountRecord = {
    id: newId("rec"),
    ownerId: input.user.id,
    kind: input.kind,
    title,
    fields: sanitizeFields(input.kind, input.fields),
    internalNotes: cleanNotes(input.internalNotes),
    publication: "private",
    publicListing: null,
    createdAt: now,
    updatedAt: now,
  };
  await getAccountRepository().save(record);
  return { record };
}

export async function updateRecord(input: {
  userId: string;
  id: string;
  title: unknown;
  fields: unknown;
  internalNotes: unknown;
}): Promise<{ record: AccountRecord } | { error: string }> {
  const current = await getOwnRecord(input.userId, input.id);
  if (!current) return { error: "Record not found." };
  const title = cleanTitle(input.title);
  if (title.length < 2) return { error: "Add a short title." };
  const next: AccountRecord = {
    ...current,
    title,
    fields: sanitizeFields(current.kind, input.fields),
    internalNotes: cleanNotes(input.internalNotes),
    updatedAt: new Date().toISOString(),
  };
  await getAccountRepository().save(next);
  return { record: next };
}

export async function deleteRecord(
  userId: string,
  id: string,
): Promise<{ ok: true } | { error: string }> {
  const current = await getOwnRecord(userId, id);
  if (!current) return { error: "Record not found." };
  await getAccountRepository().delete(id);
  return { ok: true };
}

export async function publishRecord(input: {
  user: SessionUser;
  id: string;
  keys: unknown;
  title?: unknown;
  fields?: unknown;
  internalNotes?: unknown;
}): Promise<{ record: AccountRecord; listing: PublicListing } | { error: string }> {
  if (!input.user.accountType) return { error: "Choose an account type before publishing." };
  const current = await getOwnRecord(input.user.id, input.id);
  if (!current) return { error: "Record not found." };
  const title = input.title === undefined ? current.title : cleanTitle(input.title);
  if (title.length < 2) return { error: "Add a short title." };
  const fields =
    input.fields === undefined ? current.fields : sanitizeFields(current.kind, input.fields);
  const internalNotes =
    input.internalNotes === undefined ? current.internalNotes : cleanNotes(input.internalNotes);
  const keys = Array.isArray(input.keys)
    ? input.keys.filter((key): key is string => typeof key === "string")
    : [];
  const now = new Date().toISOString();
  const listing = buildPublicListing({
    id: current.id,
    kind: current.kind,
    title,
    fields,
    accountType: input.user.accountType,
    publisherName: publisherName(input.user),
    keys,
    publishedAt: current.publicListing?.publishedAt ?? now,
    updatedAt: now,
  });
  const next: AccountRecord = {
    ...current,
    title,
    fields,
    internalNotes,
    publication: "published",
    publicListing: listing,
    updatedAt: now,
  };
  await getAccountRepository().save(next);
  return { record: next, listing };
}

export async function unpublishRecord(
  userId: string,
  id: string,
): Promise<{ record: AccountRecord } | { error: string }> {
  const current = await getOwnRecord(userId, id);
  if (!current) return { error: "Record not found." };
  const next: AccountRecord = {
    ...current,
    publication: "private",
    publicListing: null,
    updatedAt: new Date().toISOString(),
  };
  await getAccountRepository().save(next);
  return { record: next };
}

export async function listPublicListings(input: {
  q?: string;
  category?: string;
}): Promise<PublicListing[]> {
  const records = await getAccountRepository().listPublished();
  const query = (input.q ?? "").trim().toLowerCase();
  const category = isListingCategory(input.category) ? input.category : null;
  return records
    .map((record) => record.publicListing)
    .filter((listing): listing is PublicListing => Boolean(listing))
    .filter((listing) => (category ? listing.category === category : true))
    .filter((listing) => {
      if (!query) return true;
      const haystack = [
        listing.title,
        listing.publisherName,
        ACCOUNT_TYPE_LABEL[listing.accountType],
        kindDef(listing.kind).noun,
        ...listing.disclosed.flatMap((field) => [field.label, field.value]),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
}

export async function getPublicListing(id: string): Promise<PublicListing | null> {
  const record = await getAccountRepository().getById(id);
  if (!record || record.publication !== "published" || !record.publicListing) return null;
  return record.publicListing;
}

export async function createEnquiry(input: {
  user: SessionUser;
  listingId: string;
  message: unknown;
}): Promise<{ ok: true } | { error: string }> {
  const record = await getAccountRepository().getById(input.listingId);
  if (!record || record.publication !== "published" || !record.publicListing) {
    return { error: "That listing is not available." };
  }
  if (record.ownerId === input.user.id) {
    return { error: "You cannot enquire on your own listing." };
  }
  const message = typeof input.message === "string" ? input.message.trim().slice(0, 2000) : "";
  if (message.length < 2) return { error: "Write a short message." };
  const enquiry: AccountEnquiry = {
    id: newId("enq"),
    listingId: record.id,
    fromUserId: input.user.id,
    fromName: publisherName(input.user),
    toUserId: record.ownerId,
    message,
    createdAt: new Date().toISOString(),
  };
  await getAccountRepository().saveEnquiry(enquiry);
  return { ok: true };
}

export async function updateProfile(
  userId: string,
  input: ProfileInput,
): Promise<{ user: SessionUser } | { error: string }> {
  const stored = await findUserById(userId);
  if (!stored) return { error: "Account not found." };
  const fullName = (input.fullName ?? stored.fullName).trim();
  if (fullName.length < 2) return { error: "Name is required." };
  let accountType = stored.accountType ?? null;
  if (input.accountType !== undefined) {
    if (accountType && input.accountType !== accountType) {
      return { error: "Account type cannot be changed." };
    }
    if (!accountType) {
      if (!isAccountType(input.accountType)) return { error: "Choose an account type." };
      accountType = input.accountType;
    }
  }
  const profile = sanitizeProfile(
    input.profile === undefined ? (stored.profile ?? emptyProfile()) : input.profile,
  );
  const updated = await updateUser({
    ...stored,
    fullName,
    companyName:
      input.companyName === undefined
        ? stored.companyName
        : input.companyName.trim() || undefined,
    phone: input.phone === undefined ? stored.phone : input.phone.trim() || undefined,
    accountType,
    profile,
    updatedAt: new Date().toISOString(),
  });
  if (!updated) return { error: "Account not found." };
  return {
    user: {
      id: updated.id,
      email: updated.email,
      fullName: updated.fullName,
      companyName: updated.companyName,
      phone: updated.phone,
      accountType: updated.accountType ?? null,
      emailVerifiedAt: updated.emailVerifiedAt ?? null,
    },
  };
}

export async function readProfile(userId: string): Promise<{
  user: SessionUser;
  profile: AccountProfile;
} | null> {
  const stored = await findUserById(userId);
  if (!stored) return null;
  return {
    user: {
      id: stored.id,
      email: stored.email,
      fullName: stored.fullName,
      companyName: stored.companyName,
      phone: stored.phone,
      accountType: stored.accountType ?? null,
      emailVerifiedAt: stored.emailVerifiedAt ?? null,
    },
    profile: sanitizeProfile(stored.profile),
  };
}

export async function changePassword(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true } | { error: string }> {
  const stored = await findUserById(input.userId);
  if (!stored) return { error: "Account not found." };
  const matches = await verifyPassword(input.currentPassword, stored.passwordHash);
  if (!matches) return { error: "Current password is incorrect." };
  if (!input.newPassword || input.newPassword.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }
  await updateUserPassword(input.userId, await hashPassword(input.newPassword));
  return { ok: true };
}
