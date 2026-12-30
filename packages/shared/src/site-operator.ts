import { UserRole } from "./user-role.js";

/**
 * A site operator keeps sites up to date: map creatives, photos, details and position.
 * The API refuses this role every route that is not listed here, so a new route is closed by default.
 */
const ALLOWED = new Set(
  [
    "GET /users/me",
    "PATCH /users/me",
    "GET /platform/config",
    "GET /platform/city3d",
    "GET /locations",
    "GET /locations/geo-facets",
    "GET /locations/nearby",
    "GET /locations/map-logos",
    "GET /locations/:id",
    "PATCH /locations/:id",
    "POST /locations/presence",
    "POST /locations/:id/presence",
    "GET /locations/:id/screens",
    "PUT /locations/:id/map-logo",
    "DELETE /locations/:id/map-logo",
    "GET /locations/:id/assets",
    "POST /locations/:id/assets/upload",
    "DELETE /locations/:id/assets/:assetId",
    "GET /locations/:id/map-ads",
    "GET /map-ads/live",
    "POST /map-ads",
    "PATCH /map-ads/:id",
    "DELETE /map-ads/:id",
    "POST /map-ads/:id/restore",
    "GET /map-ads/:id/media",
    "PUT /map-ads/:id/media",
    "PUT /map-ads/:id/media/part",
  ],
);

/** Ownership, site codes and survey approval stay with admins. */
const SITE_FIELDS = new Set([
  "name", "latitude", "longitude", "accuracyM", "capturedAt", "address", "road", "roadType",
  "junction", "city", "district", "state", "orientationDeg", "mountingType", "mountingNotes",
]);

const PRIVATE_KEY = /commercial|pricing|price|cost|amount|margin|rates?(card|json)?$/i;

export function isSiteOperator(user: { role: string }): boolean {
  return user.role === UserRole.SITE_OPERATOR;
}

export function siteOperatorMayCall(method: string, route: string, body?: unknown): boolean {
  const path = route.replace(/^\/api\/v\d+/, "");
  if (!ALLOWED.has(`${method} ${path}`)) return false;
  if (method !== "PATCH" || path !== "/locations/:id") return true;
  return Object.keys((body ?? {}) as object).every((key) => SITE_FIELDS.has(key));
}

/** A copy of a reply with rates and commercial terms left out. */
export function withoutCommercialData(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutCommercialData);
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !PRIVATE_KEY.test(key))
      .map(([key, inner]) => [key, withoutCommercialData(inner)]),
  );
}
