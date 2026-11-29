import { mkdirSync, readFileSync, writeFileSync, existsSync } from "fs";
import path from "path";
import { DEFAULT_ALERT_SETTINGS } from "@/domain/projectCargo/policy";
import type {
  AlertSettings,
  ProjectCargoAlert,
  ProjectCargoRequest,
  ProjectCargoRole,
  ProjectCargoShipment,
} from "@/domain/projectCargo/types";

export interface ProjectCargoState {
  roles: Record<string, ProjectCargoRole>;
  requests: ProjectCargoRequest[];
  shipments: ProjectCargoShipment[];
  alerts: ProjectCargoAlert[];
  settings: AlertSettings;
}

function emptyState(): ProjectCargoState {
  return {
    roles: {},
    requests: [],
    shipments: [],
    alerts: [],
    settings: { ...DEFAULT_ALERT_SETTINGS, recipientUserIds: [], recipientEmails: [] },
  };
}

let memory: ProjectCargoState = emptyState();

function persistEnabled(): boolean {
  return process.env.NODE_ENV !== "test" && !process.env.VITEST;
}

function filePath(): string {
  return path.join(process.cwd(), ".data", "project-cargo.json");
}

function loadFromDisk(): void {
  if (!persistEnabled()) return;
  const file = filePath();
  if (!existsSync(file)) return;
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as ProjectCargoState;
    memory = {
      ...emptyState(),
      ...parsed,
      settings: { ...DEFAULT_ALERT_SETTINGS, ...parsed.settings },
    };
  } catch {
    memory = emptyState();
  }
}

function saveToDisk(): void {
  if (!persistEnabled()) return;
  const file = filePath();
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(memory));
}

let loaded = false;

export function getProjectCargoState(): ProjectCargoState {
  if (!loaded) {
    loaded = true;
    loadFromDisk();
  }
  return memory;
}

export function mutateProjectCargoState(
  update: (state: ProjectCargoState) => void,
): ProjectCargoState {
  const state = getProjectCargoState();
  update(state);
  saveToDisk();
  return state;
}

export function resetProjectCargoForTests(): void {
  memory = emptyState();
  loaded = true;
}
