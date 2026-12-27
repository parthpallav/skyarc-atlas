import type { FastifyInstance } from "fastify";
import { platformConfigBodySchema, city3dConfigBodySchema } from "@skyarc/validation";
import { DEFAULT_PLATFORM_CONFIG, parsePlatformConfig, parseCity3dConfig } from "@skyarc/shared";
import { prisma } from "../../lib/prisma.js";
import { loadPlatformConfig } from "../../lib/commercial-config.js";
import { invalidateLocationCaches } from "../../lib/cache/location-cache.js";
import { canManageOrganizations } from "../../lib/rbac.js";
import { forbidden } from "../../lib/errors.js";
import { success } from "../../lib/response.js";

export async function platformRoutes(fastify: FastifyInstance) {
  fastify.get(
    "/platform/premium-formats",
    { preHandler: [fastify.authenticate] },
    async () => {
      const config = await loadPlatformConfig();
      return success({ premiumFormats: config.premiumFormats });
    }
  );

  fastify.get("/platform/config", { preHandler: [fastify.authenticate] }, async (request) => {
    if (!canManageOrganizations(request.user)) throw forbidden();
    const config = await loadPlatformConfig();
    return success(config);
  });

  fastify.patch("/platform/config", { preHandler: [fastify.authenticate] }, async (request) => {
    if (!canManageOrganizations(request.user)) throw forbidden();
    const body = platformConfigBodySchema.parse(request.body);
    const current = await loadPlatformConfig();
    const next = {
      defaultSkyarcMarginPercent:
        body.defaultSkyarcMarginPercent ?? current.defaultSkyarcMarginPercent,
      currency: body.currency ?? current.currency,
      showVendorDetailsOnLocationPage:
        body.showVendorDetailsOnLocationPage ?? current.showVendorDetailsOnLocationPage,
      premiumFormats: body.premiumFormats ?? current.premiumFormats,
    };
    const row = await prisma.platformConfig.upsert({
      where: { id: "default" },
      create: { id: "default", data: next },
      update: { data: next },
    });
    invalidateLocationCaches();
    return success(parsePlatformConfig(row.data ?? DEFAULT_PLATFORM_CONFIG));
  });

  // City 3D look and named places. Own row so it never mixes with the commercial settings.
  fastify.get("/platform/city3d", { preHandler: [fastify.authenticate] }, async () => {
    const row = await prisma.platformConfig.findUnique({ where: { id: "city3d" } });
    return success(parseCity3dConfig(row?.data));
  });

  fastify.put("/platform/city3d", { preHandler: [fastify.authenticate] }, async (request) => {
    if (!canManageOrganizations(request.user)) throw forbidden();
    const body = city3dConfigBodySchema.parse(request.body);
    const current = await prisma.platformConfig.findUnique({ where: { id: "city3d" } });
    const before = parseCity3dConfig(current?.data);
    const next = parseCity3dConfig({
      theme: { ...before.theme, ...(body.theme ?? {}) },
      places: body.places ?? before.places,
      siteIcons: body.siteIcons ?? before.siteIcons,
    });
    await prisma.platformConfig.upsert({
      where: { id: "city3d" },
      create: { id: "city3d", data: next as unknown as object },
      update: { data: next as unknown as object },
    });
    return success(next);
  });
}
