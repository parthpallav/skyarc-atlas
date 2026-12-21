import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("whatsapp vendor inventory migration", () => {
  it("creates a unique phone link and a unique provider message id", () => {
    const sql = readFileSync(
      new URL(
        "../../../../prisma/migrations/0013_whatsapp_vendor_inventory/migration.sql",
        import.meta.url
      ),
      "utf8"
    );
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "VendorWhatsAppLink"');
    expect(sql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "VendorWhatsAppLink_e164_key"');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS "VendorSheetUpload"');
    expect(sql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "VendorSheetUpload_providerMessageId_key"');
  });
});
