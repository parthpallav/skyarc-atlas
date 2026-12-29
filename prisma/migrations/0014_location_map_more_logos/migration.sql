-- A digital site can show up to 3 brand logos in turn.
ALTER TABLE "LocationMapLogo" ADD COLUMN IF NOT EXISTS "moreDataUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
