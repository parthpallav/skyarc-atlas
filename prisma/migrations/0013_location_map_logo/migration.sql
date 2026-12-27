-- Brand logo shown on a site's hoarding in City 3D.
CREATE TABLE IF NOT EXISTS "LocationMapLogo" (
  "locationId" UUID NOT NULL,
  "dataUrl" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LocationMapLogo_pkey" PRIMARY KEY ("locationId"),
  CONSTRAINT "LocationMapLogo_locationId_fkey"
    FOREIGN KEY ("locationId") REFERENCES "Location"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);
