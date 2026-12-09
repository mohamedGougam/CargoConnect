import type { AccountProfile, AccountType, ListingCategory, RecordKind } from "./types";

export interface FieldDef {
  key: string;
  label: string;
  multiline?: boolean;
  options?: string[];
  /** Private fields stay on the record and are never offered for publication. */
  visibility: "private" | "optional";
}

export interface KindDef {
  kind: RecordKind;
  accountType: AccountType;
  action: string;
  noun: string;
  category: (fields: Record<string, string>) => ListingCategory;
  fields: FieldDef[];
}

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  "cargo-owner": "Client / Cargo Owner",
  broker: "Maritime Broker",
  "logistics-company": "Maritime Logistics Company",
};

export const ACCOUNT_TYPE_SUMMARY: Record<AccountType, string> = {
  "cargo-owner": "Individuals or companies with cargo that needs transportation.",
  broker: "Brokers who connect cargo owners with vessels, shipping companies and logistics services.",
  "logistics-company":
    "Companies providing maritime transportation, shipping, freight forwarding or related logistics.",
};

export const CATEGORY_LABEL: Record<ListingCategory, string> = {
  "shipment-requirements": "Shipment requirements",
  "recurring-requirements": "Recurring transportation requirements",
  "brokerage-services": "Brokerage services",
  "vessels-capacity": "Available vessels and capacity",
  "containers-equipment": "Containers and equipment",
  "logistics-services": "Maritime logistics services",
};

const OWNED_OR_NETWORK = ["Owned", "Accessible through a commercial relationship"];

export const KIND_DEFS: KindDef[] = [
  {
    kind: "shipment",
    accountType: "cargo-owner",
    action: "Create shipment",
    noun: "One-time shipment",
    category: () => "shipment-requirements",
    fields: [
      { key: "cargoDescription", label: "Cargo description", multiline: true, visibility: "optional" },
      { key: "cargoType", label: "Cargo type", visibility: "optional" },
      { key: "weight", label: "Weight", visibility: "optional" },
      { key: "dimensions", label: "Dimensions", visibility: "optional" },
      { key: "volume", label: "Volume", visibility: "optional" },
      { key: "origin", label: "Origin", visibility: "optional" },
      { key: "destination", label: "Destination", visibility: "optional" },
      { key: "departure", label: "Preferred departure", visibility: "optional" },
      { key: "delivery", label: "Preferred delivery", visibility: "optional" },
      {
        key: "specialRequirements",
        label: "Special transportation requirements",
        multiline: true,
        visibility: "optional",
      },
    ],
  },
  {
    kind: "recurring-requirement",
    accountType: "cargo-owner",
    action: "Create recurring shipment requirement",
    noun: "Recurring shipment",
    category: () => "recurring-requirements",
    fields: [
      { key: "cargoDescription", label: "Cargo description", multiline: true, visibility: "optional" },
      { key: "origin", label: "Regular origin", visibility: "optional" },
      { key: "destination", label: "Regular destination", visibility: "optional" },
      { key: "frequency", label: "Shipment frequency", visibility: "optional" },
      { key: "volume", label: "Estimated cargo volume", visibility: "optional" },
      { key: "duration", label: "Expected contract duration", visibility: "optional" },
      {
        key: "requirements",
        label: "Transportation requirements",
        multiline: true,
        visibility: "optional",
      },
    ],
  },
  {
    kind: "brokerage-service",
    accountType: "broker",
    action: "Add brokerage service",
    noun: "Brokerage service",
    category: () => "brokerage-services",
    fields: [
      { key: "description", label: "Service description", multiline: true, visibility: "optional" },
      { key: "specializations", label: "Areas of specialization", visibility: "optional" },
      { key: "cargoTypes", label: "Supported cargo types", visibility: "optional" },
      { key: "coverage", label: "Geographical coverage", visibility: "optional" },
      { key: "ports", label: "Ports and trade routes", multiline: true, visibility: "optional" },
    ],
  },
  {
    kind: "broker-asset",
    accountType: "broker",
    action: "Add vessel or equipment",
    noun: "Vessel or equipment",
    category: (fields) =>
      fields.assetClass === "Vessel" ? "vessels-capacity" : "containers-equipment",
    fields: [
      {
        key: "assetClass",
        label: "Asset class",
        options: ["Vessel", "Container", "Equipment"],
        visibility: "optional",
      },
      {
        key: "availability",
        label: "How this asset is available",
        options: OWNED_OR_NETWORK,
        visibility: "optional",
      },
      { key: "description", label: "Description", multiline: true, visibility: "optional" },
      { key: "partner", label: "Commercial relationship", visibility: "private" },
    ],
  },
  {
    kind: "network-capacity",
    accountType: "broker",
    action: "Add available capacity",
    noun: "Available capacity",
    category: () => "vessels-capacity",
    fields: [
      { key: "route", label: "Route or region", visibility: "optional" },
      { key: "capacity", label: "Capacity", visibility: "optional" },
      {
        key: "availability",
        label: "How this capacity is available",
        options: OWNED_OR_NETWORK,
        visibility: "optional",
      },
      { key: "description", label: "Description", multiline: true, visibility: "optional" },
      { key: "partner", label: "Commercial relationship", visibility: "private" },
    ],
  },
  {
    kind: "network-service",
    accountType: "broker",
    action: "Add logistics service",
    noun: "Logistics service",
    category: () => "logistics-services",
    fields: [
      { key: "description", label: "Service description", multiline: true, visibility: "optional" },
      { key: "coverage", label: "Coverage", visibility: "optional" },
      {
        key: "availability",
        label: "How this service is available",
        options: OWNED_OR_NETWORK,
        visibility: "optional",
      },
      { key: "partner", label: "Commercial relationship", visibility: "private" },
    ],
  },
  {
    kind: "fleet-vessel",
    accountType: "logistics-company",
    action: "Add vessel",
    noun: "Vessel",
    category: () => "vessels-capacity",
    fields: [
      { key: "vesselType", label: "Vessel type", visibility: "optional" },
      { key: "capacity", label: "Capacity", visibility: "optional" },
      {
        key: "availability",
        label: "How this vessel is available",
        options: OWNED_OR_NETWORK,
        visibility: "optional",
      },
      { key: "description", label: "Description", multiline: true, visibility: "optional" },
      { key: "partner", label: "Commercial relationship", visibility: "private" },
    ],
  },
  {
    kind: "available-capacity",
    accountType: "logistics-company",
    action: "Add available capacity",
    noun: "Available capacity",
    category: () => "vessels-capacity",
    fields: [
      { key: "vessel", label: "Vessel", visibility: "optional" },
      { key: "route", label: "Route or region", visibility: "optional" },
      { key: "capacity", label: "Available capacity", visibility: "optional" },
      { key: "window", label: "Availability window", visibility: "optional" },
      { key: "description", label: "Description", multiline: true, visibility: "optional" },
    ],
  },
  {
    kind: "container-availability",
    accountType: "logistics-company",
    action: "Add container availability",
    noun: "Container availability",
    category: () => "containers-equipment",
    fields: [
      { key: "equipment", label: "Container or equipment type", visibility: "optional" },
      { key: "quantity", label: "Quantity", visibility: "optional" },
      { key: "location", label: "Location", visibility: "optional" },
      { key: "description", label: "Description", multiline: true, visibility: "optional" },
    ],
  },
  {
    kind: "logistics-service",
    accountType: "logistics-company",
    action: "Add logistics service",
    noun: "Logistics service",
    category: () => "logistics-services",
    fields: [
      { key: "description", label: "Service description", multiline: true, visibility: "optional" },
      { key: "regions", label: "Operational regions", visibility: "optional" },
      { key: "ports", label: "Ports served", visibility: "optional" },
      { key: "cargo", label: "Cargo specializations", visibility: "optional" },
    ],
  },
  {
    kind: "sailing",
    accountType: "logistics-company",
    action: "Add sailing",
    noun: "Sailing",
    category: () => "vessels-capacity",
    fields: [
      { key: "vessel", label: "Vessel", visibility: "optional" },
      { key: "origin", label: "Origin", visibility: "optional" },
      { key: "destination", label: "Destination", visibility: "optional" },
      { key: "departure", label: "Departure", visibility: "optional" },
      { key: "arrival", label: "Arrival", visibility: "optional" },
      { key: "route", label: "Trade route", visibility: "optional" },
    ],
  },
];

const KIND_BY_ID = Object.fromEntries(KIND_DEFS.map((def) => [def.kind, def])) as Record<
  RecordKind,
  KindDef
>;

export function kindDef(kind: RecordKind): KindDef {
  return KIND_BY_ID[kind];
}

export function kindsFor(accountType: AccountType): KindDef[] {
  return KIND_DEFS.filter((def) => def.accountType === accountType);
}

export interface ProfileField {
  key: keyof AccountProfile | "fullName" | "companyName" | "phone";
  label: string;
  multiline?: boolean;
}

export const PROFILE_FIELDS: Record<AccountType, ProfileField[]> = {
  "cargo-owner": [
    { key: "fullName", label: "Individual or company name" },
    { key: "industry", label: "Industry" },
    { key: "country", label: "Country" },
    { key: "phone", label: "Contact information" },
    { key: "description", label: "Business description", multiline: true },
    { key: "cargoTypes", label: "Typical cargo types" },
    { key: "regions", label: "Preferred transportation regions" },
  ],
  broker: [
    { key: "fullName", label: "Broker or company name" },
    { key: "country", label: "Country" },
    { key: "phone", label: "Contact information" },
    { key: "description", label: "Business description", multiline: true },
    { key: "services", label: "Brokerage services", multiline: true },
    { key: "specializations", label: "Areas of specialization" },
    { key: "cargoTypes", label: "Supported cargo types" },
    { key: "coverage", label: "Geographical coverage" },
    { key: "ports", label: "Ports covered" },
    { key: "routes", label: "Trade routes covered" },
  ],
  "logistics-company": [
    { key: "companyName", label: "Company name" },
    { key: "country", label: "Country" },
    { key: "phone", label: "Contact information" },
    { key: "description", label: "Company description", multiline: true },
    { key: "services", label: "Logistics services", multiline: true },
    { key: "regions", label: "Operational regions" },
    { key: "ports", label: "Ports served" },
    { key: "cargoTypes", label: "Cargo specializations" },
  ],
};
