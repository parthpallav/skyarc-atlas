// Settings for the Rajkot 3D city: colours, lighting and the named places an admin has set up.
// Stored as one JSON row; this file is the single place that says what is valid.

export const CITY3D_SKY_MODES = ["auto", "day", "sunset", "night"] as const;
export type City3dSkyMode = (typeof CITY3D_SKY_MODES)[number];

export const CITY3D_MAX_PLACES = 60;
/** Pole designs a site's marker can use. A site with no choice follows its size and number of screens. */
export const CITY3D_ICON_KINDS = ["wide", "tall", "double", "butterfly", "vshape"] as const;
export type City3dIconKind = (typeof CITY3D_ICON_KINDS)[number];
export const CITY3D_MAX_SITE_ICONS = 2000;
export const CITY3D_MAX_LOGO_CHARS = 90_000;

/** An LED site plays one logo per slot. Slot counts and timings of a hoarding's map logos. */
export const MAP_LOGO_MAX_SLOTS = 48;
export const MAP_LOGO_DEFAULT_SECONDS = 10;
export const MAP_LOGO_MAX_SECONDS = 300;

const HEX_COLOUR = /^#[0-9a-fA-F]{6}$/;
const LOGO_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const PLACE_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const SITE_ID = /^[0-9a-fA-F-]{8,64}$/;

export interface City3dTheme {
  /** null means the engine's natural look. */
  ground: string | null;
  grass: string | null;
  water: string | null;
  roadMajor: string | null;
  roadMinor: string | null;
  footpath: string | null;
  buildings: string | null;
  /** Pin and label colour for our sites and highlighted places. */
  accent: string;
  sky: City3dSkyMode;
}

export interface City3dPlace {
  id: string;
  name: string;
  /** Second name shown under the first, for example in Gujarati. */
  nameLocal: string | null;
  latitude: number;
  longitude: number;
  highlight: boolean;
  /** Small image as a data URL (png, jpeg or webp). */
  logo: string | null;
}

export interface City3dConfig {
  theme: City3dTheme;
  places: City3dPlace[];
  /** Manual marker design per site id. A site that is not listed stays automatic. */
  siteIcons: Record<string, City3dIconKind>;
}

export const DEFAULT_CITY3D_CONFIG: City3dConfig = {
  theme: {
    ground: null,
    grass: null,
    water: null,
    roadMajor: null,
    roadMinor: null,
    footpath: null,
    buildings: null,
    accent: "#6d28d9",
    sky: "auto",
  },
  places: [],
  siteIcons: {},
};

export function isHexColour(v: unknown): v is string {
  return typeof v === "string" && HEX_COLOUR.test(v);
}
export function isLogoDataUrl(v: unknown): v is string {
  return typeof v === "string" && v.length <= CITY3D_MAX_LOGO_CHARS && LOGO_DATA_URL.test(v);
}
export function isIconKind(v: unknown): v is City3dIconKind {
  return typeof v === "string" && (CITY3D_ICON_KINDS as readonly string[]).includes(v);
}
export function isSiteId(v: unknown): v is string {
  return typeof v === "string" && SITE_ID.test(v);
}
export function isPlaceId(v: unknown): v is string {
  return typeof v === "string" && PLACE_ID.test(v);
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const text = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

function parsePlace(raw: unknown): City3dPlace | null {
  const p = obj(raw);
  const name = text(p.name, 80);
  const lat = p.latitude;
  const lng = p.longitude;
  if (!isPlaceId(p.id) || !name) return null;
  if (typeof lat !== "number" || typeof lng !== "number" || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return {
    id: p.id,
    name,
    nameLocal: text(p.nameLocal, 80) || null,
    latitude: lat,
    longitude: lng,
    highlight: p.highlight === true,
    logo: isLogoDataUrl(p.logo) ? p.logo : null,
  };
}

/** Reads stored data leniently: anything invalid falls back to the default, nothing throws. */
export function parseCity3dConfig(raw: unknown): City3dConfig {
  const root = obj(raw);
  const t = obj(root.theme);
  const d = DEFAULT_CITY3D_CONFIG.theme;
  const colour = (v: unknown, fallback: string | null) => (isHexColour(v) ? v : fallback);
  const theme: City3dTheme = {
    ground: colour(t.ground, d.ground),
    grass: colour(t.grass, d.grass),
    water: colour(t.water, d.water),
    roadMajor: colour(t.roadMajor, d.roadMajor),
    roadMinor: colour(t.roadMinor, d.roadMinor),
    footpath: colour(t.footpath, d.footpath),
    buildings: colour(t.buildings, d.buildings),
    accent: colour(t.accent, d.accent) as string,
    sky: CITY3D_SKY_MODES.includes(t.sky as City3dSkyMode) ? (t.sky as City3dSkyMode) : d.sky,
  };
  const seen = new Set<string>();
  const places: City3dPlace[] = [];
  for (const item of Array.isArray(root.places) ? root.places : []) {
    const place = parsePlace(item);
    if (place && !seen.has(place.id) && places.length < CITY3D_MAX_PLACES) {
      seen.add(place.id);
      places.push(place);
    }
  }
  const siteIcons: Record<string, City3dIconKind> = {};
  for (const [id, kind] of Object.entries(obj(root.siteIcons))) {
    if (isSiteId(id) && isIconKind(kind) && Object.keys(siteIcons).length < CITY3D_MAX_SITE_ICONS) siteIcons[id] = kind;
  }
  return { theme, places, siteIcons };
}
