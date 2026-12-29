import type { FastifyInstance } from "fastify";
import { locationPresenceBatchBodySchema } from "@skyarc/validation";
import { canAccessLocation, canReadLocations } from "../../lib/rbac.js";
import { prisma } from "../../lib/prisma.js";
import { forbidden } from "../../lib/errors.js";
import { success } from "../../lib/response.js";
import { touchLocationPresence } from "../../lib/cache/presence-cache.js";

// A list page watches many sites. One request for all of them keeps it under the rate limit.
export async function presenceBatchRoutes(fastify: FastifyInstance) {
  fastify.post("/locations/presence", { preHandler: [fastify.authenticate] }, async (request) => {
    if (!canReadLocations(request.user)) throw forbidden();
    const { ids } = locationPresenceBatchBodySchema.parse(request.body ?? {});
    const sites = await prisma.location.findMany({
      where: { id: { in: ids } },
      select: { id: true, organizationId: true, createdByUserId: true, archivedAt: true },
    });
    const seen = sites.filter((site) => canAccessLocation(request.user, site));
    for (const site of seen) touchLocationPresence(site.id, request.user.id);
    return success({ recorded: seen.length });
  });
}
