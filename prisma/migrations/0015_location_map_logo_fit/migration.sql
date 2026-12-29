-- How a brand logo sits on its board: fit, fill or stretch.
ALTER TABLE "LocationMapLogo" ADD COLUMN IF NOT EXISTS "fit" TEXT NOT NULL DEFAULT 'fit';
