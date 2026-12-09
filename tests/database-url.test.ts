import { describe, expect, it } from "vitest";
import { databaseUrlForClient } from "../src/server/db/client";

describe("databaseUrlForClient", () => {
  it("drops channel_binding and keeps sslmode", () => {
    const url = databaseUrlForClient(
      "postgresql://app:secret@ep-example-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require",
    );
    const parsed = new URL(url);
    expect(parsed.searchParams.get("sslmode")).toBe("require");
    expect(parsed.searchParams.has("channel_binding")).toBe(false);
    expect(parsed.hostname).toContain("-pooler.");
    expect(parsed.password).toBe("secret");
  });

  it("leaves a local connection string unchanged", () => {
    const local = "postgres://postgres:cc_persist_test@127.0.0.1:54329/cc_persist";
    expect(databaseUrlForClient(local)).toBe(local);
  });
});
