-- Artwork per screen and slot, with dates. Safe to run again.
CREATE TABLE IF NOT EXISTS "MapAd" (
  "id" UUID NOT NULL PRIMARY KEY,
  "screenId" UUID NOT NULL REFERENCES "Screen"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "slot" INTEGER NOT NULL,
  "brandName" TEXT NOT NULL DEFAULT '',
  "startsOn" TEXT NOT NULL,
  "endsOn" TEXT,
  "seconds" INTEGER NOT NULL DEFAULT 10,
  "fit" TEXT NOT NULL DEFAULT 'fit',
  "dataUrl" TEXT NOT NULL,
  "mediaKey" TEXT,
  "mediaType" TEXT,
  "createdByUserId" UUID,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "MapAd_screenId_slot_idx" ON "MapAd"("screenId", "slot");

-- Today's site logos move to each location's first screen, live from today (India).
INSERT INTO "MapAd" ("id", "screenId", "slot", "startsOn", "seconds", "fit", "dataUrl")
SELECT gen_random_uuid(), first.id, logo.n::int,
       to_char((now() AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD'),
       COALESCE(l."slotSeconds"[logo.n::int], 10), l."fit", logo.url
FROM "LocationMapLogo" l
JOIN LATERAL (SELECT s.id FROM "Screen" s WHERE s."locationId" = l."locationId" ORDER BY s."label" LIMIT 1) first ON true
CROSS JOIN LATERAL unnest(array_prepend(l."dataUrl", l."moreDataUrls")) WITH ORDINALITY AS logo(url, n)
WHERE logo.url <> '' AND NOT EXISTS (SELECT 1 FROM "MapAd" m WHERE m."screenId" = first.id);
