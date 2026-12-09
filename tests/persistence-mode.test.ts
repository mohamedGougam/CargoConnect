import { afterEach, describe, expect, it } from "vitest";
import {
  clearRepositoryCache,
  getRepositories,
  PersistenceRequiredError,
} from "@/server/commercial/repos";

describe("production business persistence", () => {
  const previous = {
    node: process.env.NODE_ENV,
    store: process.env.COMMERCIAL_STORE,
    url: process.env.DATABASE_URL,
  };

  afterEach(() => {
    setNodeEnv(previous.node);
    process.env.COMMERCIAL_STORE = previous.store;
    if (previous.url === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous.url;
    clearRepositoryCache();
  });

  it("does not accept in-memory business records when production has no database", () => {
    setNodeEnv("production");
    process.env.COMMERCIAL_STORE = "memory";
    delete process.env.DATABASE_URL;
    clearRepositoryCache();
    expect(() => getRepositories()).toThrow(PersistenceRequiredError);
  });
});

function setNodeEnv(value: string | undefined): void {
  (process.env as Record<string, string | undefined>).NODE_ENV = value;
}
