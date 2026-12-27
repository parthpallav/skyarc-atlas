/** Numbers for the City 3D hoarding markers. */
import { playbackOf } from "./logo-slots";

/** Largest box with the image's own shape that fits inside the face, centred. */
export function fitContain(imageW: number, imageH: number, boxW: number, boxH: number) {
  const scale = Math.min(boxW / imageW, boxH / imageH);
  const width = imageW * scale;
  const height = imageH * scale;
  return { x: (boxW - width) / 2, y: (boxH - height) / 2, width, height };
}

/** How artwork sits on the board: whole with a margin, cropped to cover it, or stretched to its edges. */
export type ArtworkFit = "fit" | "fill" | "stretch";
export interface SiteArtwork {
  /** One per slot. An empty string is a slot with no logo. */
  logos: string[];
  /** Seconds each slot's logo stays up. Missing means 10 for every slot. */
  seconds?: number[];
  fit: ArtworkFit;
}

export function withLogos<T extends { id: string }>(sites: T[], artwork: Record<string, SiteArtwork>, show: boolean) {
  return sites.map((s) => {
    const mine = artwork[s.id];
    const played = show && mine ? playbackOf(mine.logos, mine.seconds ?? []) : { logos: [] as string[], seconds: [] as number[] };
    return {
      ...s,
      logos: played.logos,
      logoSeconds: played.seconds,
      logoFit: show ? (mine?.fit ?? "fit") : ("fit" as ArtworkFit),
    };
  });
}

/** What floats above a board. Names show only on hover or selection, so the map stays clear. */
export function hoardingTag(input: { name: string; number: number | null; hovered: boolean; active: boolean }) {
  const { name, number, hovered, active } = input;
  if (hovered || active) return { label: name, number };
  return number === null ? null : { label: "", number };
}


/**
 * Frame colour of a board, and whether it glows. All sites glow until a plan narrows it down.
 * A featured site (highlighted by an admin) keeps glowing in the brand colour even then.
 */
export function boardStyle(input: { active: boolean; inPlan: boolean; planPicked: boolean; accent: string; featured?: boolean }) {
  const { active, inPlan, planPicked, accent, featured = false } = input;
  if (active) return { frame: "#0d9488", highlight: true };
  if (inPlan) return { frame: "#ffb020", highlight: true };
  if (featured) return { frame: accent, highlight: true };
  return planPicked ? { frame: "#23262d", highlight: false } : { frame: accent, highlight: true };
}

/** Main places drawn on the city: the highlighted ones, plus whichever one is picked. */
export function visiblePlaces<T extends { id: string; highlight?: boolean }>(places: T[], activeId: string | null) {
  return places.filter((p) => p.highlight || p.id === activeId);
}

/** The rectangle to draw an image into, on a face of faceW x faceH. "fill" overflows and is clipped. */
export function placeArtwork(fit: ArtworkFit, imageW: number, imageH: number, faceW: number, faceH: number) {
  if (fit === "stretch") return { x: 0, y: 0, width: faceW, height: faceH };
  if (fit === "fill") {
    const scale = Math.max(faceW / imageW, faceH / imageH);
    const width = imageW * scale;
    const height = imageH * scale;
    return { x: (faceW - width) / 2, y: (faceH - height) / 2, width, height };
  }
  const box = fitContain(imageW, imageH, faceW * 0.84, faceH * 0.76);
  return { ...box, x: box.x + faceW * 0.08, y: box.y + faceH * 0.12 };
}

/** The pole designs, measured in their own pixels (public/brand/pole-*.png). `metres` is the real height. */
export const POLES = {
  wide: {
    src: "/brand/pole-wide.png", width: 630, height: 640, foot: [316, 638], metres: 30, artwork: { width: 1024, height: 576 },
    screens: [{ tl: [22, 52], tr: [617, 69], bl: [22, 386], br: [617, 379] }],
  },
  tall: {
    src: "/brand/pole-tall.png", width: 205, height: 640, foot: [101, 639], metres: 34, artwork: { width: 512, height: 1024 },
    screens: [{ tl: [7, 47], tr: [192, 33], bl: [7, 410], br: [192, 416] }],
  },
  double: {
    src: "/brand/pole-double.png", width: 382, height: 640, foot: [190, 639], metres: 34, artwork: { width: 1024, height: 512 },
    screens: [
      { tl: [12, 43], tr: [370, 43], bl: [12, 222], br: [370, 222] },
      { tl: [12, 252], tr: [370, 252], bl: [12, 432], br: [370, 432] },
    ],
  },
  /** Two tall, upright screens side by side on one pole, as on Trikon Baug. Chosen by hand only. */
  butterfly: {
    src: "/brand/pole-butterfly.png", width: 418, height: 640, foot: [209, 639], metres: 34, artwork: { width: 512, height: 1024 },
    screens: [
      { tl: [7, 47], tr: [192, 33], bl: [7, 410], br: [192, 416] },
      { tl: [220, 47], tr: [405, 33], bl: [220, 410], br: [405, 416] },
    ],
  },
  /** Two wide boards facing different ways, in a V on one pole: the dual facing site. */
  vshape: {
    src: "/brand/pole-vshape.png", width: 800, height: 640, foot: [400, 637], metres: 32, artwork: { width: 1024, height: 576 },
    screens: [
      { tl: [23, 59], tr: [391, 114], bl: [23, 392], br: [391, 334] },
      { tl: [413, 102], tr: [784, 75], bl: [413, 340], br: [784, 386] },
    ],
  },
} as const;

export type PoleKind = keyof typeof POLES;

/** A site with two faces is dual facing, so it gets the V; otherwise the design follows its shape. */
export function poleKind(widthFt: number | null | undefined, heightFt: number | null | undefined, faces = 1): PoleKind {
  if (faces >= 2) return "vshape";
  return widthFt && heightFt && heightFt > widthFt ? "tall" : "wide";
}

/** A manual choice wins. Without one, the design follows the site's size and number of screens. */
export function resolvePoleKind(
  override: PoleKind | null | undefined,
  widthFt: number | null | undefined,
  heightFt: number | null | undefined,
  faces = 1,
): PoleKind {
  return override && override in POLES ? override : poleKind(widthFt, heightFt, faces);
}

/** Adds each site's manual marker design. Sites with no choice keep the automatic one. */
export function withIcons<T extends { id: string }>(sites: T[], siteIcons: Readonly<Record<string, PoleKind>>) {
  return sites.map((s) => ({ ...s, iconKind: siteIcons[s.id] as PoleKind | undefined }));
}

const ICON_KIND_LABELS: Record<PoleKind, string> = { wide: "Wide board", tall: "Tall board", double: "Two screens", butterfly: "Butterfly", vshape: "V-shaped" };
export function iconKindLabel(kind: PoleKind): string {
  return ICON_KIND_LABELS[kind];
}

/** Room under the pole for the ring that marks the spot, in artwork pixels. */
export const FOOT_ROOM = 24;

/** Canvas size of a marker, and the point of it that sits on the site (0..1 from the bottom left). */
export function markerCanvas(kind: PoleKind) {
  const pole = POLES[kind];
  const height = pole.height + FOOT_ROOM;
  return { width: pole.width, height, anchor: [pole.foot[0] / pole.width, 1 - pole.foot[1] / height] as const };
}

/**
 * On-screen height in pixels. The pole has its real size against the roads, with a floor so it
 * can still be found from far away. The ceiling follows the size of the map, so zooming in keeps
 * growing the pole until it takes up about 60% of the map's height.
 */
const MARKER_MAX_PX = 130;
const MARKER_MAX_ZOOMED_PX = 560;
export function markerHeight(metresPerPixel: number, metres: number, viewPx?: number): number {
  const ceiling = viewPx ? Math.max(MARKER_MAX_PX, Math.min(MARKER_MAX_ZOOMED_PX, Math.round(viewPx * 0.6))) : MARKER_MAX_PX;
  return Math.round(Math.min(ceiling, Math.max(52, metres / metresPerPixel)));
}

export function recommendedArtwork(kind: PoleKind) {
  return POLES[kind].artwork;
}
