import { describe, expect, it } from "vitest";
import { buildBridgeApp } from "../app.js";
import { loadBridgeEnv } from "../env.js";

const env = loadBridgeEnv({
  BRIDGE_DATABASE_URL: "postgresql://skyarc:skyarc@localhost:5432/skyarc_atlas",
  BRIDGE_SERVICE_TOKEN: "test-bridge-token-min-16",
  PULSE_INTERNAL_URL: "http://127.0.0.1:3999",
});

describe("WhatsApp webhook", () => {
  it("accepts a JSON webhook body without crashing", async () => {
    const app = await buildBridgeApp(env);
    const res = await app.inject({
      method: "POST",
      url: "/webhooks/whatsapp",
      headers: { "content-type": "application/json" },
      payload: { entry: [] },
    });
    expect(res.statusCode).toBeGreaterThan(0);
    expect(res.statusCode).not.toBe(404);
    await app.close();
  });
});
