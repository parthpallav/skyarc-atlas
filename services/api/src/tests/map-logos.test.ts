import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  location: { findUnique: vi.fn() },
  locationMapLogo: { findMany: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
}));
vi.mock("../lib/prisma.js", () => ({ prisma: db }));

import { mapLogoRoutes } from "../modules/locations/map-logos.js";

const id = "11111111-1111-4111-8111-111111111111";
const logo = "data:image/png;base64,iVBORw0KGgo=";
const second = "data:image/png;base64,iVBORw0KGgoAAAA=";

async function call(role: string, method: "GET" | "PUT" | "DELETE", url: string, payload?: object) {
  const app = Fastify();
  app.decorate("authenticate", async (request: { user?: unknown }) => {
    request.user = { id: "u1", role, organizationId: null };
  });
  app.setErrorHandler((error: { statusCode?: number; name: string }, _req, reply) => {
    reply.status(error.name === "ZodError" ? 400 : (error.statusCode ?? 500)).send({});
  });
  await app.register(mapLogoRoutes);
  return app.inject({ method, url, payload });
}

const siteWith = (inventoryType: string) => ({ id, organizationId: null, createdByUserId: "x", screens: [{ inventories: [{ inventoryType }] }] });

beforeEach(() => {
  vi.clearAllMocks();
  db.location.findUnique.mockResolvedValue(siteWith("BILLBOARD"));
  db.locationMapLogo.findMany.mockResolvedValue([{ locationId: id, dataUrl: logo, moreDataUrls: [second], fit: "fill", slotSeconds: [10, 25], slotCount: 12 }]);
});

describe("map logos: reading", () => {
  // VIEWER and SALES are older staff roles that Atlas treats as media planners.
  it.each(["SUPERADMIN", "ADMIN", "MEDIA_PLANNER", "SALES", "VIEWER"])("gives logos to %s", async (role) => {
    const res = await call(role, "GET", "/locations/map-logos");
    expect(res.json().data).toEqual({ [id]: { logos: [logo, second], fit: "fill", seconds: [10, 25], slotCount: 12 } });
  });

  it.each(["CLIENT_VIEWER", "VENDOR", "VENDOR_ADMIN", "VENDOR_OPS", "FIELD_OPERATOR"])("gives %s nothing", async (role) => {
    const res = await call(role, "GET", "/locations/map-logos");
    expect(res.json().data).toEqual({});
    expect(db.locationMapLogo.findMany).not.toHaveBeenCalled();
  });
});

describe("map logos: saving", () => {
  it("saves for an admin", async () => {
    const res = await call("ADMIN", "PUT", `/locations/${id}/map-logo`, { logos: [logo] });
    expect(res.statusCode).toBe(200);
    expect(db.locationMapLogo.upsert).toHaveBeenCalledOnce();
  });

  it.each(["CLIENT_VIEWER", "VENDOR", "VIEWER"])("refuses %s", async (role) => {
    expect((await call(role, "PUT", `/locations/${id}/map-logo`, { logos: [logo] })).statusCode).toBe(403);
    expect((await call(role, "DELETE", `/locations/${id}/map-logo`)).statusCode).toBe(403);
    expect(db.locationMapLogo.upsert).not.toHaveBeenCalled();
    expect(db.locationMapLogo.deleteMany).not.toHaveBeenCalled();
  });

  it("takes several logos for a digital site, and keeps their order", async () => {
    db.location.findUnique.mockResolvedValue(siteWith("DIGITAL_SCREEN"));
    const res = await call("ADMIN", "PUT", `/locations/${id}/map-logo`, { logos: [logo, second, logo] });
    expect(res.statusCode).toBe(200);
    expect(db.locationMapLogo.upsert.mock.calls[0][0].update).toEqual({ dataUrl: logo, moreDataUrls: [second, logo], fit: "fit", slotSeconds: [], slotCount: null });
  });

  it("refuses more than one logo on a site that is not digital", async () => {
    expect((await call("ADMIN", "PUT", `/locations/${id}/map-logo`, { logos: [logo, second] })).statusCode).toBe(400);
    expect((await call("ADMIN", "PUT", `/locations/${id}/map-logo`, { logos: [logo], slotCount: 6 })).statusCode).toBe(400);
    expect(db.locationMapLogo.upsert).not.toHaveBeenCalled();
  });

  it("saves how the artwork sits on the board, and refuses unknown choices", async () => {
    await call("ADMIN", "PUT", `/locations/${id}/map-logo`, { logos: [logo], fit: "stretch" });
    expect(db.locationMapLogo.upsert.mock.calls[0][0].update.fit).toBe("stretch");
    expect((await call("ADMIN", "PUT", `/locations/${id}/map-logo`, { logos: [logo], fit: "tile" })).statusCode).toBe(400);
  });

  it("refuses links, SVG and oversized images", async () => {
    for (const bad of ["https://x.test/a.png", "data:image/svg+xml;base64,PHN2Zz4=", "data:image/png;base64," + "A".repeat(200_000)]) {
      expect((await call("ADMIN", "PUT", `/locations/${id}/map-logo`, { logos: [bad] })).statusCode).toBe(400);
    }
  });

  it("says not found for a missing site", async () => {
    db.location.findUnique.mockResolvedValue(null);
    expect((await call("ADMIN", "PUT", `/locations/${id}/map-logo`, { logos: [logo] })).statusCode).toBe(404);
  });

  it("removes for an admin", async () => {
    expect((await call("ADMIN", "DELETE", `/locations/${id}/map-logo`)).statusCode).toBe(200);
    expect(db.locationMapLogo.deleteMany).toHaveBeenCalledWith({ where: { locationId: id } });
  });
});

describe("map logos: slots of a digital site", () => {
  const digital = () => db.location.findUnique.mockResolvedValue(siteWith("DIGITAL"));
  const put = (body: object) => call("ADMIN", "PUT", `/locations/${id}/map-logo`, body);
  const many = (n: number) => Array.from({ length: n }, () => logo);

  it("takes a logo for each of 12 slots, each with its own seconds, and the slot count", async () => {
    digital();
    const seconds = Array.from({ length: 12 }, (_, i) => 10 + i);
    const res = await put({ logos: many(12), seconds, slotCount: 12 });
    expect(res.statusCode).toBe(200);
    const update = db.locationMapLogo.upsert.mock.calls[0][0].update;
    expect(update.slotSeconds).toEqual(seconds);
    expect(update.slotCount).toBe(12);
    expect(update.moreDataUrls).toHaveLength(11);
  });

  it("allows up to 48 slots and no more", async () => {
    digital();
    expect((await put({ logos: many(48), slotCount: 48 })).statusCode).toBe(200);
    expect((await put({ logos: many(49) })).statusCode).toBe(400);
    expect((await put({ logos: [logo], slotCount: 49 })).statusCode).toBe(400);
    expect((await put({ logos: [logo], slotCount: 0 })).statusCode).toBe(400);
  });

  it("keeps an empty slot in its place, so later logos stay in their own slots", async () => {
    digital();
    const res = await put({ logos: [logo, "", second], seconds: [10, 10, 10] });
    expect(res.statusCode).toBe(200);
    expect(db.locationMapLogo.upsert.mock.calls[0][0].update.moreDataUrls).toEqual(["", second]);
  });

  it("refuses a save with no logo at all", async () => {
    digital();
    expect((await put({ logos: ["", ""] })).statusCode).toBe(400);
  });

  it("refuses seconds that are missing for a slot, below 1, above 300 or not whole", async () => {
    digital();
    expect((await put({ logos: many(3), seconds: [10, 10] })).statusCode).toBe(400);
    expect((await put({ logos: many(2), seconds: [10, 0] })).statusCode).toBe(400);
    expect((await put({ logos: many(2), seconds: [10, 301] })).statusCode).toBe(400);
    expect((await put({ logos: many(2), seconds: [10, 7.5] })).statusCode).toBe(400);
    expect(db.locationMapLogo.upsert).not.toHaveBeenCalled();
  });

  it("gives back empty slots and seconds for a row saved before slots existed", async () => {
    db.locationMapLogo.findMany.mockResolvedValue([{ locationId: id, dataUrl: logo, moreDataUrls: [], fit: "fit" }]);
    const res = await call("ADMIN", "GET", "/locations/map-logos");
    expect(res.json().data[id]).toEqual({ logos: [logo], fit: "fit", seconds: [], slotCount: null });
  });
});
