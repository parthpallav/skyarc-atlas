-- Share a planner-built campaign with a brand (client) organisation.
ALTER TABLE "Campaign" ADD COLUMN IF NOT EXISTS "clientOrganizationId" UUID;

CREATE INDEX IF NOT EXISTS "Campaign_clientOrganizationId_idx"
  ON "Campaign" ("clientOrganizationId");

DO $$ BEGIN
  ALTER TABLE "Campaign"
    ADD CONSTRAINT "Campaign_clientOrganizationId_fkey"
    FOREIGN KEY ("clientOrganizationId") REFERENCES "Organization"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Campaigns a brand user already created belong to that brand's organisation.
UPDATE "Campaign" c
SET "clientOrganizationId" = u."organizationId"
FROM "User" u
WHERE c."createdByUserId" = u."id"
  AND u."role" = 'CLIENT_VIEWER'
  AND c."clientOrganizationId" IS NULL;
