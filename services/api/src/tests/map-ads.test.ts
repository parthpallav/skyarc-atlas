import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  screen: { findUnique: vi.fn() },
  location: { findUnique: vi.fn() },
  mapAd: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
}));
vi.mock("../lib/prisma.js", () => ({ prisma: db }));

import { mapAdRoutes } from "../modules/locations/map-ads.js";
import { createMockStorage } from "../lib/storage/mock.js";

const id = "11111111-1111-4111-8111-111111111111";
const poster = "data:image/png;base64,iVBORw0KGgo=";
const body = { screenId: id, slot: 1, brandName: "Mango", startsOn: "2027-01-01", endsOn: "2027-01-31", seconds: 10, fit: "fit", poster };
const row = { ...body, id, poster: undefined, dataUrl: poster, mediaKey: null, mediaType: null, deletedAt: null };
const site = { id, organizationId: null, createdByUserId: "x" };
const storage = createMockStorage();

async function call(role: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object | Buffer, type?: string) {
  const app = Fastify();
  app.decorate("authenticate", async (request: { user?: unknown }) => {
    request.user = { id: "u1", role, organizationId: null };
  });
  app.setErrorHandler((error: { statusCode?: number; name: string; message: string }, _req, reply) => {
    reply.status(error.name === "ZodError" ? 400 : (error.statusCode ?? 500)).send({ error: { message: error.message } });
  });
  await app.register(mapAdRoutes, { storage });
  return app.inject({ method, url, payload, headers: type ? { "content-type": type } : undefined });
}

beforeEach(() => {
  vi.clearAllMocks();
  db.screen.findUnique.mockResolvedValue({ id, location: site });
  db.mapAd.findMany.mockResolvedValue([]);
  db.mapAd.findFirst.mockResolvedValue({ ...row, screen: { location: site } });
  db.mapAd.create.mockResolvedValue(row);
  db.mapAd.update.mockResolvedValue(row);
});

describe("map ads: saving", () => {
  it("creates an entry", async () => {
    const res = await call("ADMIN", "POST", "/map-ads", body);
    expect(res.statusCode).toBe(200);
    expect(db.mapAd.create.mock.calls[0][0].data).toMatchObject({ screenId: id, slot: 1, dataUrl: poster, createdByUserId: "u1" });
  });
  it("rejects a clash and names it", async () => {
    db.mapAd.findMany.mockResolvedValue([{ ...row, id: "22222222-2222-4222-8222-222222222222", brandName: "Kiwi" }]);
    const res = await call("ADMIN", "POST", "/map-ads", body);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.message).toContain("Kiwi (2027-01-01 to 2027-01-31)");
    expect(db.mapAd.create).not.toHaveBeenCalled();
  });
  it("rejects an end before the start, and a date that does not exist", async () => {
    expect((await call("ADMIN", "POST", "/map-ads", { ...body, endsOn: "2026-12-31" })).statusCode).toBe(400);
    expect((await call("ADMIN", "POST", "/map-ads", { ...body, startsOn: "2027-02-30", endsOn: null })).statusCode).toBe(400);
    expect((await call("ADMIN", "PATCH", `/map-ads/${id}`, { endsOn: "2026-12-31" })).statusCode).toBe(400);
  });
  it.each(["CLIENT_VIEWER", "VENDOR", "FIELD_OPERATOR"])("refuses %s", async (role) => {
    expect((await call(role, "POST", "/map-ads", body)).statusCode).toBe(403);
    expect((await call(role, "DELETE", `/map-ads/${id}`)).statusCode).toBe(403);
    expect((await call(role, "GET", `/map-ads/${id}/media`)).statusCode).toBe(403);
    expect((await call(role, "GET", "/map-ads/live")).json().data).toEqual({});
    expect(db.mapAd.findMany).not.toHaveBeenCalled();
  });
  it("removes by marking, so it can be restored", async () => {
    await call("ADMIN", "DELETE", `/map-ads/${id}`);
    expect(db.mapAd.update.mock.calls[0][0].data.deletedAt).toBeInstanceOf(Date);
    await call("ADMIN", "POST", `/map-ads/${id}/restore`);
    expect(db.mapAd.update.mock.calls[1][0].data).toEqual({ deletedAt: null });
  });
});

describe("map ads: files", () => {
  const gif = Buffer.from("GIF89a-not-really");
  it("stores a GIF and serves it back", async () => {
    expect((await call("ADMIN", "PUT", `/map-ads/${id}/media`, gif, "image/gif")).statusCode).toBe(200);
    const { mediaKey, mediaType } = db.mapAd.update.mock.calls[0][0].data;
    expect(mediaType).toBe("image/gif");
    db.mapAd.findFirst.mockResolvedValue({ ...row, mediaKey, mediaType, screen: { location: site } });
    const res = await call("ADMIN", "GET", `/map-ads/${id}/media`);
    expect(res.headers["content-type"]).toBe("image/gif");
    expect(res.rawPayload.equals(gif)).toBe(true);
  });
  it("rejects bytes that are not the claimed type", async () => {
    const res = await call("ADMIN", "PUT", `/map-ads/${id}/media`, Buffer.from("<html></html>"), "video/mp4");
    expect(res.statusCode).toBe(400);
    expect(db.mapAd.update).not.toHaveBeenCalled();
  });
});

describe("map ads: what is live", () => {
  it("groups live entries by site, with screens in label order", async () => {
    db.mapAd.findMany.mockResolvedValue([
      { ...row, screen: { id, label: "A", location: { id: "L1", screens: [{ id: "s2", label: "B" }, { id, label: "A" }] } } },
    ]);
    const res = await call("MEDIA_PLANNER", "GET", "/map-ads/live?day=2027-01-15");
    const where = db.mapAd.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ deletedAt: null, startsOn: { lte: "2027-01-15" } });
    expect(res.json().data.L1.screens.map((s: { label: string }) => s.label)).toEqual(["A", "B"]);
    expect(res.json().data.L1.screens[0].slots[0]).toMatchObject({ slot: 1, poster, mediaType: null, brandName: "Mango" });
  });
});

// The app already reads videos and images for site photos before these routes are added.
describe("map ads: inside the app", () => {
  it("starts and takes files when another part already reads that type", async () => {
    const app = Fastify();
    app.decorate("authenticate", async (request: { user?: unknown }) => { request.user = { id: "u1", role: "ADMIN", organizationId: null }; });
    app.addContentTypeParser("video/mp4", { parseAs: "buffer", bodyLimit: 10 }, (_r, b, done) => done(null, b));
    await app.register(mapAdRoutes, { storage });
    const file = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(100)]);
    const res = await app.inject({ method: "PUT", url: `/map-ads/${id}/media`, payload: file, headers: { "content-type": "video/mp4" } });
    expect(res.statusCode).toBe(200);
  });
});
