import type { FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import { mapAdBodySchema, mapAdPatchSchema, mapAdDaySchema, mapAdPartSchema, uuidSchema } from "@skyarc/validation";
import {
  MAP_AD_MEDIA_LIMITS,
  canWriteLocation,
  findClash,
  indiaDate,
  canManageMapContent,
  mediaProblem,
  type AuthUser,
  type MapAdSpan,
} from "@skyarc/shared";
import { prisma } from "../../lib/prisma.js";
import { forbidden, notFound, validationError } from "../../lib/errors.js";
import { success } from "../../lib/response.js";
import type { StorageProvider } from "../../lib/storage/types.js";
import { createPartStore } from "./media-parts.js";

type Row = {
  id: string; screenId: string; slot: number; brandName: string; startsOn: string; endsOn: string | null;
  seconds: number; fit: string; dataUrl: string; mediaType: string | null;
};

const view = (r: Row) => ({
  id: r.id, screenId: r.screenId, slot: r.slot, brandName: r.brandName, startsOn: r.startsOn, endsOn: r.endsOn,
  seconds: r.seconds, fit: r.fit, poster: r.dataUrl, mediaType: r.mediaType,
});

const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label);

// Step 1 is for the team only: an entry says which brand is on which screen, and when.
export async function mapAdRoutes(fastify: FastifyInstance, { storage }: { storage: StorageProvider }) {
  const maxFile = Math.max(...Object.values(MAP_AD_MEDIA_LIMITS));
  for (const type of Object.keys(MAP_AD_MEDIA_LIMITS)) {
    // Site photo uploads may read this type already; the upload route below sets its own size limit.
    if (fastify.hasContentTypeParser(type)) continue;
    fastify.addContentTypeParser(type, { parseAs: "buffer", bodyLimit: maxFile }, (_request, body, done) => done(null, body));
  }
  const auth = { preHandler: [fastify.authenticate] };

  function requireWrite(user: AuthUser, site: Parameters<typeof canWriteLocation>[1]) {
    if (!canWriteLocation(user, site)) throw forbidden();
  }

  async function ownAd(user: AuthUser, params: unknown) {
    if (!canManageMapContent(user)) throw forbidden();
    const id = uuidSchema.parse((params as { id: string }).id);
    const ad = await prisma.mapAd.findFirst({ where: { id }, include: { screen: { include: { location: true } } } });
    if (!ad) throw notFound("Entry not found");
    requireWrite(user, ad.screen.location);
    return ad;
  }

  async function refuseClash(next: MapAdSpan) {
    if (next.endsOn && next.endsOn < next.startsOn) throw validationError("The end date is before the start date.");
    const others = await prisma.mapAd.findMany({ where: { screenId: next.screenId, slot: next.slot, deletedAt: null } });
    const clash = findClash(others, next);
    if (clash) {
      const name = clash.brandName || "another entry";
      throw validationError(`Slot ${next.slot} is already taken by ${name} (${clash.startsOn} to ${clash.endsOn ?? "no end date"}).`);
    }
  }

  const slotCountOf = (screen: { inventories: { slotCapacity: number }[] }) =>
    Math.max(1, ...screen.inventories.map((i) => i.slotCapacity));

  fastify.get("/map-ads/live", auth, async (request) => {
    if (!canManageMapContent(request.user)) return success({});
    const day = mapAdDaySchema.parse((request.query as { day?: string }).day) ?? indiaDate(Date.now());
    const rows = await prisma.mapAd.findMany({
      where: { deletedAt: null, startsOn: { lte: day }, OR: [{ endsOn: null }, { endsOn: { gte: day } }] },
      orderBy: { slot: "asc" },
      include: { screen: { include: { location: { select: { id: true, screens: { select: { id: true, label: true, inventories: { select: { slotCapacity: true } } } } } } } } },
    });
    const sites = Object.fromEntries(
      rows.map(({ screen: { location } }) => [
        location.id,
        {
          screens: [...location.screens].sort(byLabel).map((s) => ({
            screenId: s.id,
            label: s.label,
            slotCount: slotCountOf(s),
            slots: rows.filter((r) => r.screenId === s.id).map(view),
          })),
        },
      ]),
    );
    return success(sites);
  });

  fastify.get("/locations/:id/map-ads", auth, async (request) => {
    if (!canManageMapContent(request.user)) throw forbidden();
    const id = uuidSchema.parse((request.params as { id: string }).id);
    const site = await prisma.location.findUnique({
      where: { id },
      include: { screens: { include: { inventories: { select: { slotCapacity: true } } } } },
    });
    if (!site) throw notFound("Location not found");
    const rows = await prisma.mapAd.findMany({
      where: { deletedAt: null, screen: { locationId: id } },
      orderBy: [{ slot: "asc" }, { startsOn: "asc" }],
    });
    return success({
      screens: [...site.screens].sort(byLabel).map((s) => ({
        screenId: s.id,
        label: s.label,
        slotCount: slotCountOf(s),
      })),
      ads: rows.map(view),
    });
  });

  fastify.post("/map-ads", auth, async (request) => {
    if (!canManageMapContent(request.user)) throw forbidden();
    const { poster, ...fields } = mapAdBodySchema.parse(request.body);
    const screen = await prisma.screen.findUnique({ where: { id: fields.screenId }, include: { location: true } });
    if (!screen) throw notFound("Screen not found");
    requireWrite(request.user, screen.location);
    await refuseClash(fields);
    const created = await prisma.mapAd.create({ data: { ...fields, dataUrl: poster, createdByUserId: request.user.id } });
    return success(view(created));
  });

  fastify.patch("/map-ads/:id", auth, async (request) => {
    const ad = await ownAd(request.user, request.params);
    const { poster, ...changes } = mapAdPatchSchema.parse(request.body);
    await refuseClash({ ...ad, ...changes });
    // A new still picture replaces any GIF or video; a new file is attached afterwards.
    const picture = poster ? { dataUrl: poster, mediaKey: null, mediaType: null } : {};
    return success(view(await prisma.mapAd.update({ where: { id: ad.id }, data: { ...changes, ...picture } })));
  });

  fastify.delete("/map-ads/:id", auth, async (request) => {
    const ad = await ownAd(request.user, request.params);
    await prisma.mapAd.update({ where: { id: ad.id }, data: { deletedAt: new Date() } });
    return success({ removed: true });
  });

  fastify.post("/map-ads/:id/restore", auth, async (request) => {
    const ad = await ownAd(request.user, request.params);
    await refuseClash(ad);
    await prisma.mapAd.update({ where: { id: ad.id }, data: { deletedAt: null } });
    return success({ restored: true });
  });

  const contentType = (headers: Record<string, unknown>) => String(headers["content-type"] ?? "").split(";")[0];

  async function saveFile(adId: string, type: string, file: Buffer) {
    const problem = mediaProblem(type, file.length, file.subarray(0, 16));
    if (problem) throw validationError(problem);
    const key = `map-ads/${adId}/${randomUUID()}`;
    await storage.putObject({ key, body: file, contentType: type });
    await prisma.mapAd.update({ where: { id: adId }, data: { mediaKey: key, mediaType: type } });
    return success({ saved: true });
  }

  fastify.put("/map-ads/:id/media", { ...auth, bodyLimit: maxFile }, async (request) => {
    const ad = await ownAd(request.user, request.params);
    if (!Buffer.isBuffer(request.body)) throw validationError("Use a GIF, MP4 or WebM file.");
    return saveFile(ad.id, contentType(request.headers), request.body);
  });

  // The web host refuses requests over a few MB, so larger files come in pieces.
  const addPart = createPartStore(maxFile);
  fastify.put("/map-ads/:id/media/part", { ...auth, bodyLimit: maxFile }, async (request) => {
    const ad = await ownAd(request.user, request.params);
    const { index, count } = mapAdPartSchema.parse(request.query);
    if (!Buffer.isBuffer(request.body)) throw validationError("Use a GIF, MP4 or WebM file.");
    const file = addPart(`${ad.id}:${request.user.id}`, index, count, request.body);
    return file ? saveFile(ad.id, contentType(request.headers), file) : success({ saved: false });
  });

  fastify.get("/map-ads/:id/media", auth, async (request, reply) => {
    const ad = await ownAd(request.user, request.params);
    const file = ad.mediaKey ? await storage.getObject(ad.mediaKey) : null;
    if (!file) throw notFound("No file for this entry");
    return reply.header("content-type", ad.mediaType!).header("cache-control", "private, max-age=3600").send(file);
  });
}
