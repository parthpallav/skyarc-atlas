/**
 * Paints a site marker: the pole artwork, the brand's logo on its screen and a ring on the ground.
 * One painter is shared by the 3D city and the simple map, so both look the same.
 */
import { FOOT_ROOM, POLES, markerCanvas, placeArtwork, type ArtworkFit, type PoleKind } from "./hoarding";

export const DEFAULT_HOARDING_LOGO = "/brand/skyarc-logo-hoarding.png";
/** Strips used to lay a flat logo onto a sloping screen. */
const STRIPS = 48;

const images = new Map<string, Promise<HTMLImageElement | null>>();

function load(url: string): Promise<HTMLImageElement | null> {
  const known = images.get(url);
  if (known) return known;
  const loading = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  images.set(url, loading);
  return loading;
}

/** A logo that fails to load gives the Skyarc one. */
const loadLogo = async (src?: string) => (src ? ((await load(src)) ?? load(DEFAULT_HOARDING_LOGO)) : load(DEFAULT_HOARDING_LOGO));

/** Everything one marker needs before it can be painted. With several logos, each screen shows the next one. */
export async function loadParts(kind: PoleKind, logos: readonly string[], slot: number) {
  const picks = POLES[kind].screens.map((_, i) => (logos.length ? logos[(slot + i) % logos.length] : undefined));
  const [board, faces] = await Promise.all([load(POLES[kind].src), Promise.all(picks.map(loadLogo))]);
  return { board, faces };
}

export function createIconCanvas(kind: PoleKind): HTMLCanvasElement {
  const { width, height } = markerCanvas(kind);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

type Screen = { tl: readonly number[]; tr: readonly number[]; bl: readonly number[]; br: readonly number[] };

/** Draws the logo on a flat face first, then lays it onto the screen in upright strips. */
function paintScreen(ctx: CanvasRenderingContext2D, screen: Screen, image: HTMLImageElement, fit: ArtworkFit, ratio: number) {
  const { tl, tr, bl, br } = screen;
  const face = document.createElement("canvas");
  // The flat face has the board's true shape; a board seen at an angle squeezes it, never crops it.
  face.height = Math.round((bl[1] - tl[1] + br[1] - tr[1]) / 2);
  face.width = Math.round(face.height * ratio);
  const flat = face.getContext("2d");
  if (!flat) return;
  flat.fillStyle = "#f6f7f9";
  flat.fillRect(0, 0, face.width, face.height);
  const at = placeArtwork(fit, image.width, image.height, face.width, face.height);
  flat.drawImage(image, at.x, at.y, at.width, at.height);
  const from = face.width / STRIPS;
  const step = (tr[0] - tl[0]) / STRIPS;
  for (let i = 0; i < STRIPS; i += 1) {
    const t = (i + 0.5) / STRIPS;
    const top = tl[1] + (tr[1] - tl[1]) * t;
    const bottom = bl[1] + (br[1] - bl[1]) * t;
    ctx.drawImage(face, i * from, 0, from, face.height, tl[0] + i * step, top, step + 0.6, bottom - top);
  }
}

export function paintHoarding(
  canvas: HTMLCanvasElement,
  kind: PoleKind,
  { board, faces, frame, highlight, fit = "fit" }: Awaited<ReturnType<typeof loadParts>> & { frame: string; highlight: boolean; fit?: ArtworkFit },
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const pole = POLES[kind];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.beginPath();
  ctx.ellipse(pole.foot[0], pole.foot[1], 68, FOOT_ROOM - 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = highlight ? `${frame}80` : "rgba(0,0,0,0.3)";
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = highlight ? frame : "#23272e";
  ctx.stroke();
  if (board) ctx.drawImage(board, 0, 0, pole.width, pole.height);
  pole.screens.forEach((screen, i) => {
    const image = faces[i];
    if (image) paintScreen(ctx, screen, image, fit, pole.artwork.width / pole.artwork.height);
  });
}
