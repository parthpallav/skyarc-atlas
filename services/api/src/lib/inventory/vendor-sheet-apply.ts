import { parseVendorSheet, type VendorSheetRow } from "@skyarc/inventory-sheet";
import {
  planVendorFullReplace,
  type ExistingVendorSite,
  type VendorFullReplacePlan,
} from "./full-replace.js";

export type VendorSheetApplyInput = {
  fromE164: string;
  providerMessageId?: string;
  filename: string;
  csvText: string;
};

export type VendorSheetApplyResult = {
  status: "applied" | "held_unmatched" | "held_mismatch" | "rejected_empty" | "failed";
  uploadId: string;
  duplicate?: boolean;
  organizationId?: string;
  organizationName?: string;
  availableCount: number;
  unavailableCount: number;
  createdCount: number;
  skipped: Array<{ name: string; reason: string }>;
  priceChanges: VendorFullReplacePlan["priceChanges"];
  bookingConflicts: VendorFullReplacePlan["bookingConflicts"];
  errors: string[];
};

export type VendorSheetStore = {
  findUploadByMessageId(
    providerMessageId: string
  ): Promise<{ status: string; summary: unknown } | null>;
  findActiveLink(
    e164: string
  ): Promise<{ organizationId: string; organizationName: string } | null>;
  saveUpload(input: {
    organizationId?: string;
    fromE164: string;
    providerMessageId?: string;
    filename: string;
    csvText: string;
    status: string;
    summary: VendorSheetApplyResult;
  }): Promise<{ id: string }>;
  listVendorSites(organizationId: string): Promise<ExistingVendorSite[]>;
  applyPlan(organizationId: string, plan: VendorFullReplacePlan): Promise<void>;
};

export function normalizeE164(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function vendorNamesMatch(sheetTitle: string, organizationName: string): boolean {
  const sheet = sheetTitle.trim().toLowerCase();
  const org = organizationName.trim().toLowerCase();
  if (!sheet || !org) return true;
  return sheet.includes(org) || org.includes(sheet);
}

function emptyResult(
  status: VendorSheetApplyResult["status"],
  uploadId: string,
  errors: string[] = []
): VendorSheetApplyResult {
  return {
    status,
    uploadId,
    availableCount: 0,
    unavailableCount: 0,
    createdCount: 0,
    skipped: [],
    priceChanges: [],
    bookingConflicts: [],
    errors,
  };
}

export async function applyVendorSheet(
  store: VendorSheetStore,
  input: VendorSheetApplyInput
): Promise<VendorSheetApplyResult> {
  const fromE164 = normalizeE164(input.fromE164);
  if (input.providerMessageId) {
    const existing = await store.findUploadByMessageId(input.providerMessageId);
    if (existing) {
      const summary = existing.summary as VendorSheetApplyResult;
      return { ...summary, duplicate: true };
    }
  }

  const parsed = await parseVendorSheet({
    filename: "upload.csv",
    bytes: new TextEncoder().encode(input.csvText).buffer,
  });

  if (parsed.rows.length === 0) {
    const saved = await store.saveUpload({
      fromE164,
      providerMessageId: input.providerMessageId,
      filename: input.filename,
      csvText: input.csvText,
      status: "rejected_empty",
      summary: emptyResult("rejected_empty", "pending", parsed.errors),
    });
    const result = emptyResult("rejected_empty", saved.id, parsed.errors);
    return result;
  }

  const link = fromE164 ? await store.findActiveLink(fromE164) : null;
  if (!link) {
    const saved = await store.saveUpload({
      fromE164,
      providerMessageId: input.providerMessageId,
      filename: input.filename,
      csvText: input.csvText,
      status: "held_unmatched",
      summary: emptyResult("held_unmatched", "pending"),
    });
    return emptyResult("held_unmatched", saved.id);
  }

  if (parsed.vendorTitle && !vendorNamesMatch(parsed.vendorTitle, link.organizationName)) {
    const saved = await store.saveUpload({
      organizationId: link.organizationId,
      fromE164,
      providerMessageId: input.providerMessageId,
      filename: input.filename,
      csvText: input.csvText,
      status: "held_mismatch",
      summary: emptyResult("held_mismatch", "pending"),
    });
    return {
      ...emptyResult("held_mismatch", saved.id),
      organizationId: link.organizationId,
      organizationName: link.organizationName,
    };
  }

  const existing = await store.listVendorSites(link.organizationId);
  const plan = planVendorFullReplace({ existing, rows: parsed.rows as VendorSheetRow[] });
  await store.applyPlan(link.organizationId, plan);

  const result: VendorSheetApplyResult = {
    status: "applied",
    uploadId: "pending",
    organizationId: link.organizationId,
    organizationName: link.organizationName,
    availableCount: plan.makeAvailable.length + plan.create.length,
    unavailableCount: plan.makeUnavailable.length,
    createdCount: plan.create.length,
    skipped: plan.skipped.map((item) => ({ name: item.row.name, reason: item.reason })),
    priceChanges: plan.priceChanges,
    bookingConflicts: plan.bookingConflicts,
    errors: [],
  };
  const saved = await store.saveUpload({
    organizationId: link.organizationId,
    fromE164,
    providerMessageId: input.providerMessageId,
    filename: input.filename,
    csvText: input.csvText,
    status: "applied",
    summary: result,
  });
  return { ...result, uploadId: saved.id };
}
