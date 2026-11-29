import { COMMERCIAL_CONTACTS } from "@/data/commercial/contacts";
import { SAMPLE_PORTS } from "@/data/providers/sample/sample-ports";
import { SAMPLE_VESSELS } from "@/data/providers/sample/sample-vessels";
import type { CommercialContact } from "@/domain/commercial/types";
import type { Port, Vessel } from "@/domain/models";
import type { CatalogueProvenance } from "@/domain/projectCargo/types";

export interface PlanningCatalogue {
  provenance: CatalogueProvenance;
  vessels: Vessel[];
  ports: Port[];
  contacts: CommercialContact[];
}

/**
 * The MVP planning catalogue is the demonstration set already used by the map.
 * It is not a licensed live schedule, AIS or freight feed.
 */
export function loadPlanningCatalogue(now = new Date().toISOString()): PlanningCatalogue {
  return {
    provenance: {
      kind: "sample_demonstration",
      label: "Demonstration vessel and port catalogue",
      licensingNote:
        "Sample vessels, ports and the curated contact directory are not a licensed production feed for AIS, schedules, weather or freight.",
      asOf: now,
    },
    vessels: SAMPLE_VESSELS,
    ports: SAMPLE_PORTS,
    contacts: COMMERCIAL_CONTACTS,
  };
}
