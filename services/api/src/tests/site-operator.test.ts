import { describe, expect, it } from "vitest";
import Fastify from "fastify";
import { canManageMapContent, canWriteLocation, getDefaultLandingPath, isInternalUser, normalizeUserRole } from "@skyarc/shared";
import auth from "../plugins/auth.js";
import errorHandlerPlugin from "../plugins/error-handler.js";

const site = { id: "s", createdByUserId: "x", organizationId: null };
const operator = { id: "u", role: "SITE_OPERATOR" as const, email: "o@x.test", organizationId: null };

async function app(role: string) {
  const server = Fastify();
  await server.register(errorHandlerPlugin);
  await server.register(auth, { env: { JWT_ACCESS_SECRET: "x".repeat(40) } as never });
  const guard = { preHandler: [server.authenticate] };
  const reply = async () => ({
    data: { name: "Chowk", commercial: { a: 1 }, commercialView: {}, screens: [{ clientRate: 5, rates: [1], rateCard: {}, widthFt: 20, createdAt: new Date(0) }] },
  });
  server.get("/api/v1/locations/:id", guard, reply);
  server.patch("/api/v1/locations/:id", guard, async () => ({ ok: true }));
  server.delete("/api/v1/locations/:id", guard, async () => ({ ok: true }));
  server.put("/api/v1/map-ads/:id/media", guard, async () => ({ ok: true }));
  server.get("/api/v1/media-plans", guard, async () => ({ ok: true }));
  server.post("/api/v1/users", guard, async () => ({ ok: true }));
  const token = server.jwt.sign({ id: "u", role, email: "o@x.test", organizationId: null } as never);
  const call = (method: "GET" | "PATCH" | "DELETE" | "PUT" | "POST", url: string, payload?: object) =>
    server.inject({ method, url, payload, headers: { authorization: `Bearer ${token}` } });
  return call;
}

describe("site operator", () => {
  it("is its own role, not a media planner", () => {
    expect(normalizeUserRole("SITE_OPERATOR")).toBe("SITE_OPERATOR");
    expect(isInternalUser(operator)).toBe(false);
    expect(canManageMapContent(operator)).toBe(true);
    expect(canWriteLocation(operator, site)).toBe(true);
    expect(canWriteLocation(operator, { ...site, archivedAt: new Date() })).toBe(false);
    expect(getDefaultLandingPath("SITE_OPERATOR")).toBe("/locations");
  });

  it("may do site work and nothing else", async () => {
    const call = await app("SITE_OPERATOR");
    expect((await call("PATCH", "/api/v1/locations/1", { latitude: 22.3, longitude: 70.8 })).statusCode).toBe(200);
    expect((await call("PUT", "/api/v1/map-ads/1/media")).statusCode).toBe(200);
    expect((await call("DELETE", "/api/v1/locations/1")).statusCode).toBe(403);
    expect((await call("GET", "/api/v1/media-plans")).statusCode).toBe(403);
    expect((await call("POST", "/api/v1/users", {})).statusCode).toBe(403);
  });

  it("cannot change who owns a site or its codes", async () => {
    const call = await app("SITE_OPERATOR");
    expect((await call("PATCH", "/api/v1/locations/1", { skyarcSiteCode: "SKY-1" })).statusCode).toBe(403);
    expect((await call("PATCH", "/api/v1/locations/1", { surveyStatus: "APPROVED" })).statusCode).toBe(403);
  });

  it("never receives rates or commercial terms", async () => {
    const body = (await (await app("SITE_OPERATOR"))("GET", "/api/v1/locations/1")).json();
    expect(body.data).toEqual({ name: "Chowk", screens: [{ widthFt: 20, createdAt: new Date(0).toISOString() }] });
    const admin = (await (await app("ADMIN"))("GET", "/api/v1/locations/1")).json();
    expect(admin.data.commercial).toEqual({ a: 1 });
  });
});
