import { and, desc, eq } from "drizzle-orm";
import type { AccountEnquiry, AccountRecord } from "@/domain/account/types";
import { isRecordKind } from "@/domain/account/types";
import { getDb } from "@/server/db/client";
import { accountEnquiries, accountRecords } from "@/server/db/schema";
import { getCommercialPersistenceMode } from "@/server/commercial/repos";

interface AccountBucket {
  records: AccountRecord[];
  enquiries: AccountEnquiry[];
}

const globalBucket = globalThis as typeof globalThis & {
  __ccAccountBucket?: AccountBucket;
};

function bucket(): AccountBucket {
  if (!globalBucket.__ccAccountBucket) {
    globalBucket.__ccAccountBucket = { records: [], enquiries: [] };
  }
  return globalBucket.__ccAccountBucket;
}

export function resetAccountStoreForTests(): void {
  globalBucket.__ccAccountBucket = { records: [], enquiries: [] };
}

function asRecord(value: unknown): AccountRecord | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as AccountRecord;
  if (!record.id || !record.ownerId || !isRecordKind(record.kind)) return undefined;
  return record;
}

export interface AccountRepository {
  listForOwner(ownerId: string): Promise<AccountRecord[]>;
  getById(id: string): Promise<AccountRecord | undefined>;
  save(record: AccountRecord): Promise<AccountRecord>;
  delete(id: string): Promise<void>;
  listPublished(): Promise<AccountRecord[]>;
  listEnquiries(ownerId: string, listingId: string): Promise<AccountEnquiry[]>;
  saveEnquiry(enquiry: AccountEnquiry): Promise<void>;
  deleteEnquiries(listingId: string): Promise<void>;
}

function memoryRepository(): AccountRepository {
  return {
    async listForOwner(ownerId) {
      return bucket()
        .records.filter((record) => record.ownerId === ownerId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async getById(id) {
      return bucket().records.find((record) => record.id === id);
    },
    async save(record) {
      const records = bucket().records;
      const idx = records.findIndex((item) => item.id === record.id);
      if (idx >= 0) records[idx] = record;
      else records.push(record);
      return record;
    },
    async delete(id) {
      const state = bucket();
      state.records = state.records.filter((record) => record.id !== id);
      state.enquiries = state.enquiries.filter((enquiry) => enquiry.listingId !== id);
    },
    async listPublished() {
      return bucket()
        .records.filter(
          (record) => record.publication === "published" && record.publicListing,
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async listEnquiries(ownerId, listingId) {
      return bucket()
        .enquiries.filter(
          (enquiry) => enquiry.toUserId === ownerId && enquiry.listingId === listingId,
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async saveEnquiry(enquiry) {
      bucket().enquiries.push(enquiry);
    },
    async deleteEnquiries(listingId) {
      const state = bucket();
      state.enquiries = state.enquiries.filter((enquiry) => enquiry.listingId !== listingId);
    },
  };
}

function rowToEnquiry(row: typeof accountEnquiries.$inferSelect): AccountEnquiry {
  return {
    id: row.id,
    listingId: row.listingId,
    fromUserId: row.fromUserId,
    fromName: row.fromName,
    toUserId: row.toUserId,
    message: row.message,
    createdAt: row.createdAt.toISOString(),
  };
}

function postgresRepository(): AccountRepository {
  return {
    async listForOwner(ownerId) {
      const db = getDb();
      const rows = await db
        .select()
        .from(accountRecords)
        .where(eq(accountRecords.ownerId, ownerId))
        .orderBy(desc(accountRecords.updatedAt));
      return rows.map((row) => asRecord(row.payload)).filter((row): row is AccountRecord => Boolean(row));
    },
    async getById(id) {
      const db = getDb();
      const rows = await db
        .select()
        .from(accountRecords)
        .where(eq(accountRecords.id, id))
        .limit(1);
      return rows[0] ? asRecord(rows[0].payload) : undefined;
    },
    async save(record) {
      const db = getDb();
      const values = {
        id: record.id,
        ownerId: record.ownerId,
        kind: record.kind,
        publication: record.publication,
        payload: record,
        createdAt: new Date(record.createdAt),
        updatedAt: new Date(record.updatedAt),
      };
      await db
        .insert(accountRecords)
        .values(values)
        .onConflictDoUpdate({
          target: accountRecords.id,
          set: {
            ownerId: values.ownerId,
            kind: values.kind,
            publication: values.publication,
            payload: values.payload,
            updatedAt: values.updatedAt,
          },
        });
      return record;
    },
    async delete(id) {
      const db = getDb();
      await db.delete(accountEnquiries).where(eq(accountEnquiries.listingId, id));
      await db.delete(accountRecords).where(eq(accountRecords.id, id));
    },
    async listPublished() {
      const db = getDb();
      const rows = await db
        .select()
        .from(accountRecords)
        .where(eq(accountRecords.publication, "published"))
        .orderBy(desc(accountRecords.updatedAt));
      return rows
        .map((row) => asRecord(row.payload))
        .filter(
          (record): record is AccountRecord =>
            Boolean(record && record.publication === "published" && record.publicListing),
        );
    },
    async listEnquiries(ownerId, listingId) {
      const db = getDb();
      const rows = await db
        .select()
        .from(accountEnquiries)
        .where(
          and(eq(accountEnquiries.toUserId, ownerId), eq(accountEnquiries.listingId, listingId)),
        )
        .orderBy(desc(accountEnquiries.createdAt));
      return rows.map(rowToEnquiry);
    },
    async saveEnquiry(enquiry) {
      const db = getDb();
      await db.insert(accountEnquiries).values({
        id: enquiry.id,
        listingId: enquiry.listingId,
        fromUserId: enquiry.fromUserId,
        fromName: enquiry.fromName,
        toUserId: enquiry.toUserId,
        message: enquiry.message,
        createdAt: new Date(enquiry.createdAt),
      });
    },
    async deleteEnquiries(listingId) {
      const db = getDb();
      await db.delete(accountEnquiries).where(eq(accountEnquiries.listingId, listingId));
    },
  };
}

export function getAccountRepository(): AccountRepository {
  return getCommercialPersistenceMode() === "postgres"
    ? postgresRepository()
    : memoryRepository();
}
