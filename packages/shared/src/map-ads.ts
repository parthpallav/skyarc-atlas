/** Rules for the artwork schedule shown on the map's boards. */

export const MAP_AD_MAX_SECONDS = 300;
export const MAP_AD_MAX_VIDEO_SECONDS = 30;
export const MAP_AD_MAX_POSTER_CHARS = 180_000;
/** Files kept in storage. Still images are shrunk to a poster instead. */
export const MAP_AD_MEDIA_LIMITS = {
  "image/gif": 10 * 1024 * 1024,
  "video/mp4": 20 * 1024 * 1024,
  "video/webm": 20 * 1024 * 1024,
} as const;
export type MapAdMediaType = keyof typeof MAP_AD_MEDIA_LIMITS;

export interface MapAdSpan {
  id?: string;
  screenId: string;
  slot: number;
  /** YYYY-MM-DD, India time, included. */
  startsOn: string;
  /** Included. Null means until changed. */
  endsOn: string | null;
}

const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const FOREVER = "9999-12-31";

export const indiaDate = (nowMs: number): string => new Date(nowMs + INDIA_OFFSET_MS).toISOString().slice(0, 10);

export const isLiveOn = (ad: Pick<MapAdSpan, "startsOn" | "endsOn">, day: string): boolean =>
  ad.startsOn <= day && day <= (ad.endsOn ?? FOREVER);

/** The first other entry on the same screen and slot whose dates overlap. */
export function findClash<T extends MapAdSpan>(ads: readonly T[], next: MapAdSpan): T | undefined {
  return ads.find(
    (a) =>
      a.screenId === next.screenId &&
      a.slot === next.slot &&
      a.id !== next.id &&
      a.startsOn <= (next.endsOn ?? FOREVER) &&
      next.startsOn <= (a.endsOn ?? FOREVER),
  );
}

const startsWith = (head: Uint8Array, text: string, at = 0) => [...text].every((c, i) => head[at + i] === c.charCodeAt(0));

const SIGNATURES: Record<MapAdMediaType, (head: Uint8Array) => boolean> = {
  "image/gif": (h) => startsWith(h, "GIF87a") || startsWith(h, "GIF89a"),
  "video/mp4": (h) => startsWith(h, "ftyp", 4),
  "video/webm": (h) => [0x1a, 0x45, 0xdf, 0xa3].every((b, i) => h[i] === b),
};

/** Why a file cannot be used, or null when it can. */
export function mediaProblem(type: string, size: number, head: Uint8Array): string | null {
  if (!Object.hasOwn(MAP_AD_MEDIA_LIMITS, type)) return "Use a GIF, MP4 or WebM file.";
  const kind = type as MapAdMediaType;
  if (size === 0) return "The file is empty.";
  if (size > MAP_AD_MEDIA_LIMITS[kind]) return `The file is larger than ${MAP_AD_MEDIA_LIMITS[kind] / 1024 / 1024} MB.`;
  if (!SIGNATURES[kind](head)) return `The file is not a ${kind}.`;
  return null;
}
