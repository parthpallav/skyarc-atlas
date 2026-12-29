import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ location: { findMany: vi.fn() } }));
const touch = vi.hoisted(() => vi.fn(() => ({ expiresIn: 45 })));
vi.mock("../lib/prisma.js", () => ({ prisma: db }));
vi.mock("../lib/cache/presence-cache.js", () => ({ touchLocationPresence: touch }));

import { presenceBatchRoutes } from "../modules/locations/presence-batch.js";

const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";

async function post(role: string, payload: object) {
  const app = Fastify();
  app.decorate("authenticate", async (request: { user?: unknown }) => {
    request.user = { id: "u1", role, organizationId: null };
  });
  app.setErrorHandler((error: { statusCode?: number; name: string }, _req, reply) => {
    reply.status(error.name === "ZodError" ? 400 : (error.statusCode ?? 500)).send({});
  });
  await app.register(presenceBatchRoutes);
  return app.inject({ method: "POST", url: "/locations/presence", payload });
}

beforeEach(() => vi.clearAllMocks());

describe("presence for a whole list in one request", () => {
  it("records every site the viewer may see, and skips hidden ones", async () => {
    db.location.findMany.mockResolvedValue([
      { id: a, organizationId: null, archivedAt: null },
      { id: b, organizationId: null, archivedAt: new Date() },
    ]);
    const res = await post("CLIENT_VIEWER", { ids: [a, b], surface: "list" });
    expect(res.statusCode).toBe(200);
    expect(touch.mock.calls).toEqual([[a, "u1"]]);
    expect(db.location.findMany).toHaveBeenCalledTimes(1);
  });
  it("rejects an empty or oversized list", async () => {
    expect((await post("ADMIN", { ids: [] })).statusCode).toBe(400);
    expect((await post("ADMIN", { ids: Array(201).fill(a) })).statusCode).toBe(400);
  });
});
