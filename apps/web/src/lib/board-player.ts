/** What each face of a marker shows, and keeping its canvas painted as slots change. */
import { MAP_LOGO_DEFAULT_SECONDS } from "@skyarc/shared";
import { POLES, type ArtworkFit, type PoleKind } from "./hoarding";
import { DEFAULT_HOARDING_LOGO, loadParts, paintHoarding } from "./hoarding-icon";
import { loadMedia, type MediaPlayer } from "./map-ad-media";
import { slotAt } from "./logo-slots";

export interface LiveSlot {
  id: string;
  slot: number;
  brandName: string;
  poster: string;
  seconds: number;
  fit: ArtworkFit;
  mediaType: string | null;
}
export interface LiveScreen {
  screenId: string;
  label: string;
  /** How many slots the screen has; missing from an older API. */
  slotCount?: number;
  slots: LiveSlot[];
}
export type LiveAds = Record<string, { screens: LiveScreen[] }>;

export interface BoardSlot {
  src: string;
  seconds: number;
  fit: ArtworkFit;
  /** Set for a GIF or video, which is fetched only when the board may move. */
  media?: { id: string; type: string };
}

export function withAds<T extends { id: string }>(sites: T[], live: LiveAds, show: boolean) {
  return sites.map((s) => ({ ...s, screens: show ? live[s.id]?.screens : undefined }));
}

export function postersBySite(live: LiveAds) {
  return Object.fromEntries(
    Object.entries(live).map(([id, site]) => [id, { logos: site.screens.flatMap((s) => s.slots.map((a) => a.poster)) }]),
  );
}

const toBoardSlot = (a: LiveSlot): BoardSlot => ({
  src: a.poster,
  seconds: a.seconds,
  fit: a.fit,
  ...(a.mediaType ? { media: { id: a.id, type: a.mediaType } } : {}),
});

/** Every slot of the screen in order; one with nothing booked shows the Skyarc logo. */
function screenSlots({ slots, slotCount = 0 }: LiveScreen): BoardSlot[] {
  const count = Math.max(slotCount, ...slots.map((a) => a.slot));
  const empty: BoardSlot = { src: DEFAULT_HOARDING_LOGO, seconds: MAP_LOGO_DEFAULT_SECONDS, fit: "fit" };
  return Array.from({ length: count }, (_, i) => {
    const booked = slots.find((a) => a.slot === i + 1);
    return booked ? toBoardSlot(booked) : empty;
  });
}

/** One list of slots per face. Screens win; a marker without any uses plain logos, such as a highlighted place's. */
export function boardFaces(kind: PoleKind, site: { screens?: LiveScreen[]; logos?: readonly string[]; fit?: ArtworkFit }): BoardSlot[][] {
  const faces = POLES[kind].screens.map((_, i) => i);
  const { screens, logos = [], fit = "fit" } = site;
  if (screens?.some((s) => s.slots.length)) return faces.map((i) => screenSlots(screens[i % screens.length]));
  return faces.map((i) =>
    logos.map((_, n) => ({ src: logos[(n + i) % logos.length], seconds: MAP_LOGO_DEFAULT_SECONDS, fit })),
  );
}

export function slotNow(face: readonly BoardSlot[], nowMs: number): BoardSlot | undefined {
  return face.length ? face[slotAt(nowMs, face.map((s) => s.seconds)).index] : undefined;
}

export const MAX_MOVING_BOARDS = 4;
export function pickAnimated(sizes: ReadonlyMap<string, number>, max = MAX_MOVING_BOARDS): Set<string> {
  return new Set([...sizes].sort((a, b) => b[1] - a[1]).slice(0, max).map(([id]) => id));
}

/** On-screen size of every board that has something that can move. */
const movers = new Map<string, number>();
const TICK_MS = 100;

export interface BoardOptions {
  id: string;
  kind: PoleKind;
  faces: BoardSlot[][];
  frame: string;
  highlight: boolean;
  /** How large the board is on screen now; the largest may move. */
  size: () => number;
  onPaint?: () => void;
}

/** Paints the canvas now and whenever a slot or a moving picture changes. Returns how to stop. */
export function startBoard(canvas: HTMLCanvasElement, { id, kind, faces, frame, highlight, size, onPaint }: BoardOptions): () => void {
  const canMove = faces.some((f) => f.some((s) => s.media));
  const players = new Map<string, MediaPlayer | null>();
  let shownKey = "";
  let parts: Awaited<ReturnType<typeof loadParts>> | null = null;
  let current: (BoardSlot | undefined)[] = [];
  let stopped = false;

  const paint = (moving: boolean) => {
    if (!parts) return;
    const now = Date.now();
    const pictures = current.map((slot, i) => {
      const player = moving && slot?.media ? players.get(slot.media.id) : null;
      return player?.frame(now) ?? parts!.faces[i];
    });
    paintHoarding(canvas, kind, { board: parts.board, faces: pictures, fits: current.map((s) => s?.fit ?? "fit"), frame, highlight });
    onPaint?.();
  };

  let wasMoving = false;
  const tick = () => {
    const now = Date.now();
    const next = faces.map((f) => slotNow(f, now));
    const key = next.map((s) => s?.src.slice(-24) ?? "").join("|");
    if (key !== shownKey) {
      shownKey = key;
      void loadParts(kind, next.map((s) => s?.src)).then((loaded) => {
        if (stopped || key !== shownKey) return;
        current = next;
        parts = loaded;
        paint(wasMoving);
      });
    }
    if (!canMove) return;
    movers.set(id, size());
    const moving = pickAnimated(movers).has(id);
    if (moving) {
      for (const { media } of current.filter((s): s is BoardSlot => Boolean(s?.media))) {
        if (players.has(media!.id)) continue;
        players.set(media!.id, null);
        void loadMedia(media!.id, media!.type).then((p) => players.set(media!.id, p));
      }
      paint(true);
    } else if (wasMoving) paint(false);
    wasMoving = moving;
  };

  tick();
  const timer = window.setInterval(tick, TICK_MS);
  return () => {
    stopped = true;
    window.clearInterval(timer);
    movers.delete(id);
  };
}
