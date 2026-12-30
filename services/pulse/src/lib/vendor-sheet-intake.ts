export type VendorSheetApplyResponse = {
  status: string;
  availableCount: number;
  unavailableCount: number;
  createdCount: number;
  skipped: Array<{ name: string; reason: string }>;
  priceChanges: Array<{ name: string; oldAmount: number; newAmount: number }>;
  bookingConflicts: Array<{ name: string }>;
  organizationName?: string;
};

export type VendorSheetIntakeDeps = {
  download: (mediaId: string, filename: string) => Promise<{ csvText: string; filename: string }>;
  apply: (input: {
    fromE164: string;
    providerMessageId: string;
    filename: string;
    csvText: string;
  }) => Promise<VendorSheetApplyResponse>;
  send: (input: { toE164: string; text: string }) => Promise<unknown>;
  opsE164?: string;
};

export type VendorSheetInbound = {
  fromE164: string;
  providerMessageId: string;
  mediaId: string;
  filename: string;
  csvText?: string;
};

function vendorReply(result: VendorSheetApplyResponse): string {
  if (result.status === "held_unmatched") {
    return "This WhatsApp number is not linked to a vendor on Atlas yet. Skyarc will link it before the sheet can update inventory.";
  }
  if (result.status === "held_mismatch") {
    return "This sheet names a different vendor than the organization linked to this WhatsApp number. Skyarc will review it before inventory changes.";
  }
  if (result.status === "rejected_empty") {
    return "Atlas could not read any site rows in that file. Inventory was left unchanged.";
  }
  const skipped = result.skipped.length
    ? ` ${result.skipped.length} row(s) were skipped.`
    : "";
  return `Atlas updated your inventory. ${result.availableCount} site(s) available, ${result.unavailableCount} marked unavailable, ${result.createdCount} created.${skipped}`;
}

function operatorNotes(inbound: VendorSheetInbound, result: VendorSheetApplyResponse): string[] {
  const notes: string[] = [];
  if (result.status === "held_unmatched") {
    notes.push(`Unlinked WhatsApp ${inbound.fromE164} sent ${inbound.filename}. Inventory was not changed.`);
  }
  if (result.status === "held_mismatch") {
    notes.push(
      `WhatsApp ${inbound.fromE164} sent ${inbound.filename}, but the sheet vendor does not match ${result.organizationName ?? "the linked vendor"}.`
    );
  }
  for (const change of result.priceChanges) {
    notes.push(
      `Price change for ${result.organizationName ?? "vendor"}: ${change.name} ${change.oldAmount} → ${change.newAmount}.`
    );
  }
  for (const conflict of result.bookingConflicts) {
    notes.push(
      `${conflict.name} was marked unavailable and is still booked. Atlas may have no flight or campaign recorded for that booking.`
    );
  }
  return notes;
}

export async function handleVendorSheetIntake(
  deps: VendorSheetIntakeDeps,
  inbound: VendorSheetInbound
): Promise<VendorSheetApplyResponse> {
  const downloaded = inbound.csvText
    ? { csvText: inbound.csvText, filename: inbound.filename }
    : await deps.download(inbound.mediaId, inbound.filename);
  const result = await deps.apply({
    fromE164: inbound.fromE164,
    providerMessageId: inbound.providerMessageId,
    filename: downloaded.filename,
    csvText: downloaded.csvText,
  });
  await deps.send({ toE164: inbound.fromE164, text: vendorReply(result) });
  if (deps.opsE164) {
    for (const text of operatorNotes(inbound, result)) {
      await deps.send({ toE164: deps.opsE164, text });
    }
  }
  return result;
}
