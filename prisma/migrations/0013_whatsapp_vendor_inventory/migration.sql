-- Vendor WhatsApp numbers and stored inventory sheet uploads.
CREATE TABLE IF NOT EXISTS "VendorWhatsAppLink" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "e164" TEXT NOT NULL,
  "label" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VendorWhatsAppLink_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "VendorWhatsAppLink_e164_key" ON "VendorWhatsAppLink"("e164");
CREATE INDEX IF NOT EXISTS "VendorWhatsAppLink_organizationId_idx" ON "VendorWhatsAppLink"("organizationId");

DO $$ BEGIN
  ALTER TABLE "VendorWhatsAppLink"
    ADD CONSTRAINT "VendorWhatsAppLink_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "VendorSheetUpload" (
  "id" UUID NOT NULL,
  "organizationId" UUID,
  "fromE164" TEXT NOT NULL,
  "providerMessageId" TEXT,
  "filename" TEXT NOT NULL,
  "csvText" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "summaryJson" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "appliedAt" TIMESTAMP(3),
  CONSTRAINT "VendorSheetUpload_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "VendorSheetUpload_providerMessageId_key" ON "VendorSheetUpload"("providerMessageId");
CREATE INDEX IF NOT EXISTS "VendorSheetUpload_organizationId_createdAt_idx" ON "VendorSheetUpload"("organizationId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "VendorSheetUpload_fromE164_createdAt_idx" ON "VendorSheetUpload"("fromE164", "createdAt" DESC);

DO $$ BEGIN
  ALTER TABLE "VendorSheetUpload"
    ADD CONSTRAINT "VendorSheetUpload_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
