-- One logo per slot on an LED site: how long each slot's logo stays up, and how many slots there are.
ALTER TABLE "LocationMapLogo" ADD COLUMN IF NOT EXISTS "slotSeconds" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "LocationMapLogo" ADD COLUMN IF NOT EXISTS "slotCount" INTEGER;
