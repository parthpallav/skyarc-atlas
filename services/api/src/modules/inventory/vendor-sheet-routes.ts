import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { success } from "../../lib/response.js";
import { forbidden, notFound, unauthorized, validationError } from "../../lib/errors.js";
import { canManageOrganizations, isInternalUser, isVendorUser } from "../../lib/rbac.js";
import { uuidSchema } from "@skyarc/validation";
import { applyVendorSheet, normalizeE164 } from "../../lib/inventory/vendor-sheet-apply.js";
import { createPrismaVendorSheetStore } from "../../lib/inventory/vendor-sheet-store.js";

const linkBodySchema = z.object({
  e164: z.string().min(8).max(20),
  label: z.string().max(80).optional(),
});

const applyBodySchema = z.object({
  fromE164: z.string().min(8).max(20),
  providerMessageId: z.string().max(200).optional(),
  filename: z.string().min(1).max(200),
  csvText: z.string().max(2_000_000),
});

function requireServiceToken(request: FastifyRequest, expected: string | undefined) {
  const header = String(request.headers.authorization ?? "");
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!expected || token !== expected) throw unauthorized();
}

export async function vendorSheetRoutes(fastify: FastifyInstance) {
  const store = createPrismaVendorSheetStore();
  const serviceToken = process.env.ATLAS_SERVICE_TOKEN;

  fastify.get("/internal/whatsapp/vendor", async (request) => {
    requireServiceToken(request, serviceToken);
    const e164 = normalizeE164(String((request.query as { e164?: string }).e164 ?? ""));
    if (e164.length < 8) throw validationError("A WhatsApp number is required.");
    const link = await store.findActiveLink(e164);
    if (!link) throw notFound("No vendor is linked to this WhatsApp number.");
    return success(link);
  });

  fastify.post("/internal/inventory/vendor-sheet", async (request) => {
    requireServiceToken(request, serviceToken);
    const body = applyBodySchema.parse(request.body ?? {});
    const result = await applyVendorSheet(store, body);
    return success(result);
  });

  fastify.get("/organizations/:id/whatsapp-links", { preHandler: [fastify.authenticate] }, async (request) => {
    if (!canManageOrganizations(request.user)) throw forbidden();
    const id = uuidSchema.parse((request.params as { id: string }).id);
    const links = await prisma.vendorWhatsAppLink.findMany({
      where: { organizationId: id },
      orderBy: { createdAt: "asc" },
    });
    return success(
      links.map((link) => ({
        id: link.id,
        e164: link.e164,
        label: link.label,
        active: link.active,
      }))
    );
  });

  fastify.post("/organizations/:id/whatsapp-links", { preHandler: [fastify.authenticate] }, async (request) => {
    if (!canManageOrganizations(request.user)) throw forbidden();
    const id = uuidSchema.parse((request.params as { id: string }).id);
    const body = linkBodySchema.parse(request.body ?? {});
    const org = await prisma.organization.findUnique({ where: { id } });
    if (!org) throw notFound("Organization not found");
    if (org.type !== "VENDOR") throw validationError("WhatsApp numbers can be linked to vendor organizations only.");
    const e164 = normalizeE164(body.e164);
    if (e164.length < 8) throw validationError("Enter a valid WhatsApp number.");
    const existing = await prisma.vendorWhatsAppLink.findUnique({ where: { e164 } });
    if (existing) throw validationError("This WhatsApp number is already linked.");
    const link = await prisma.vendorWhatsAppLink.create({
      data: { organizationId: id, e164, label: body.label?.trim() || null, active: true },
    });
    return success({ id: link.id, e164: link.e164, label: link.label, active: link.active });
  });

  fastify.delete(
    "/organizations/:id/whatsapp-links/:linkId",
    { preHandler: [fastify.authenticate] },
    async (request) => {
      if (!canManageOrganizations(request.user)) throw forbidden();
      const params = request.params as { id: string; linkId: string };
      const id = uuidSchema.parse(params.id);
      const linkId = uuidSchema.parse(params.linkId);
      const link = await prisma.vendorWhatsAppLink.findFirst({ where: { id: linkId, organizationId: id } });
      if (!link) throw notFound("WhatsApp link not found");
      await prisma.vendorWhatsAppLink.delete({ where: { id: linkId } });
      return success({ deleted: true });
    }
  );

  fastify.get("/inventory/vendor-sheet-uploads", { preHandler: [fastify.authenticate] }, async (request) => {
    const user = request.user;
    const where = isInternalUser(user)
      ? {}
      : isVendorUser(user) && user.organizationId
        ? { organizationId: user.organizationId }
        : null;
    if (!where) throw forbidden();
    const uploads = await prisma.vendorSheetUpload.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { organization: { select: { name: true } } },
    });
    return success(
      uploads.map((upload) => ({
        id: upload.id,
        filename: upload.filename,
        status: upload.status,
        fromE164: upload.fromE164,
        organizationName: upload.organization?.name ?? null,
        summary: upload.summaryJson,
        createdAt: upload.createdAt.toISOString(),
      }))
    );
  });

  fastify.get(
    "/inventory/vendor-sheet-uploads/:id/file",
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const id = uuidSchema.parse((request.params as { id: string }).id);
      const upload = await prisma.vendorSheetUpload.findUnique({ where: { id } });
      if (!upload) throw notFound("Upload not found");
      const user = request.user;
      const allowed =
        isInternalUser(user) ||
        (isVendorUser(user) && user.organizationId && upload.organizationId === user.organizationId);
      if (!allowed) throw forbidden();
      return reply
        .header("Content-Type", "text/csv; charset=utf-8")
        .header("Content-Disposition", `attachment; filename="${upload.filename.replace(/"/g, "")}"`)
        .send(upload.csvText);
    }
  );
}
