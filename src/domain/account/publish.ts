import { kindDef } from "./catalogue";
import type { AccountType, PublicListing, RecordKind } from "./types";

export function sanitizeFields(
  kind: RecordKind,
  input: unknown,
): Record<string, string> {
  const allowed = new Set(kindDef(kind).fields.map((field) => field.key));
  const fields: Record<string, string> = {};
  if (!input || typeof input !== "object") return fields;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (!allowed.has(key) || typeof value !== "string") continue;
    fields[key] = value.trim().slice(0, 2000);
  }
  return fields;
}

export function buildPublicListing(input: {
  id: string;
  kind: RecordKind;
  title: string;
  fields: Record<string, string>;
  accountType: AccountType;
  publisherName: string;
  keys: string[];
  publishedAt: string;
  updatedAt: string;
}): PublicListing {
  const def = kindDef(input.kind);
  const requested = new Set(input.keys);
  const disclosed = def.fields
    .filter((field) => field.visibility === "optional" && requested.has(field.key))
    .map((field) => ({
      key: field.key,
      label: field.label,
      value: (input.fields[field.key] ?? "").trim(),
    }))
    .filter((field) => field.value.length > 0);

  return {
    id: input.id,
    kind: input.kind,
    category: def.category(input.fields),
    title: input.title.trim(),
    publisherName: input.publisherName.trim(),
    accountType: input.accountType,
    disclosed,
    publishedAt: input.publishedAt,
    updatedAt: input.updatedAt,
  };
}
