import { CITY3D_MAX_LOGO_CHARS } from "@skyarc/shared";

export const LOGO_MAX_SIDE = 128;

export function fitLogoSize(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function slugifyPlaceId(name: string, taken: readonly string[] = []): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36) || "place";
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/** Turns a picked image file into a small data URL that fits the saved-logo limit. */
export async function fileToLogoDataUrl(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
    throw new Error("Use a PNG, JPEG or WebP image.");
  }
  const bitmap = await createImageBitmap(file);
  const { width, height } = fitLogoSize(bitmap.width, bitmap.height, LOGO_MAX_SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot resize images.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  // PNG keeps transparent logos clean; fall back to WebP if it is still too big.
  for (const [type, quality] of [["image/png", undefined], ["image/webp", 0.85], ["image/webp", 0.6]] as const) {
    const url = canvas.toDataURL(type, quality);
    if (url.startsWith(`data:${type}`) && url.length <= CITY3D_MAX_LOGO_CHARS) return url;
  }
  throw new Error("That logo is too detailed. Try a simpler image.");
}
