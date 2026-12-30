import type { FastifyInstance } from "fastify";
import { locationMapLogoBodySchema, uuidSchema } from "@skyarc/validation";
import { canWriteLocation, isDigitalInventoryType, canManageMapContent, type AuthUser } from "@skyarc/shared";
import { prisma } from "../../lib/prisma.js";
import { forbidden, notFound, validationError } from "../../lib/errors.js";
import { success } from "../../lib/response.js";

// A logo says which brand is at a site, so only the internal team may see or change it.
export async function mapLogoRoutes(fastify: FastifyInstance) {
  async function editableSiteId(user: AuthUser, params: unknown): Promise<string> {
    if (!canManageMapContent(user)) throw forbidden();
    const id = uuidSchema.parse((params as { id: string }).id);
    const site = await prisma.location.findUnique({ where: { id } });
    if (!site) throw notFound("Location not found");
    if (!canWriteLocation(user, site)) throw forbidden();
    return id;
  }

  async function isDigitalSite(id: string): Promise<boolean> {
    const site = await prisma.location.findUnique({
      where: { id },
      select: { screens: { select: { inventories: { select: { inventoryType: true } } } } },
    });
    return Boolean(site?.screens.some((s) => s.inventories.some((i) => isDigitalInventoryType(i.inventoryType))));
  }

  fastify.get("/locations/map-logos", { preHandler: [fastify.authenticate] }, async (request) => {
    if (!canManageMapContent(request.user)) return success({});
    const rows = await prisma.locationMapLogo.findMany({
      select: { locationId: true, dataUrl: true, moreDataUrls: true, fit: true, slotSeconds: true, slotCount: true },
    });
    return success(
      Object.fromEntries(
        rows.map((r) => [
          r.locationId,
          { logos: [r.dataUrl, ...r.moreDataUrls], fit: r.fit, seconds: r.slotSeconds ?? [], slotCount: r.slotCount ?? null },
        ]),
      ),
    );
  });

  fastify.put("/locations/:id/map-logo", { preHandler: [fastify.authenticate] }, async (request) => {
    const id = await editableSiteId(request.user, request.params);
    const { logos, fit, seconds, slotCount } = locationMapLogoBodySchema.parse(request.body);
    const wantsSlots = logos.length > 1 || slotCount !== undefined;
    if (wantsSlots && !(await isDigitalSite(id))) throw validationError("Only a digital site has slots for several logos.");
    const [dataUrl, ...moreDataUrls] = logos;
    const slots = { slotSeconds: seconds ?? [], slotCount: slotCount ?? null };
    await prisma.locationMapLogo.upsert({
      where: { locationId: id },
      create: { locationId: id, dataUrl, moreDataUrls, fit, ...slots },
      update: { dataUrl, moreDataUrls, fit, ...slots },
    });
    return success({ saved: true });
  });

  fastify.delete("/locations/:id/map-logo", { preHandler: [fastify.authenticate] }, async (request) => {
    const id = await editableSiteId(request.user, request.params);
    await prisma.locationMapLogo.deleteMany({ where: { locationId: id } });
    return success({ removed: true });
  });
}
