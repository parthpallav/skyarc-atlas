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

type Encode = (side: number, type: string, quality?: number) => string;

// Best first: PNG keeps transparency; WebP is small but Safari cannot write it; JPEG works everywhere.
const ATTEMPTS = [["image/png", undefined], ["image/webp", 0.85], ["image/jpeg", 0.88], ["image/jpeg", 0.7]] as const;
const SHRINK = 0.8;
const SMALLEST_SIDE = 48;

/** Tries each format, then smaller sizes, until the text fits the limit. */
export function encodeWithinLimit(encode: Encode, maxSide: number, maxChars: number): string {
  for (let side = maxSide; side >= SMALLEST_SIDE; side = Math.floor(side * SHRINK)) {
    for (const [type, quality] of ATTEMPTS) {
      const url = encode(side, type, quality);
      // A browser that cannot write a type silently returns PNG instead.
      if (url.startsWith(`data:${type}`) && url.length <= maxChars) return url;
    }
  }
  throw new Error("This image could not be made small enough. Try another file.");
}

/** Turns a picked image file into a small data URL that fits the saved-logo limit. */
export async function fileToLogoDataUrl(file: File, maxSide = LOGO_MAX_SIDE, maxChars: number = CITY3D_MAX_LOGO_CHARS): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
    throw new Error("Use a PNG, JPEG or WebP image.");
  }
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot resize images.");
  try {
    return encodeWithinLimit(
      (side, type, quality) => {
        const { width, height } = fitLogoSize(bitmap.width, bitmap.height, side);
        canvas.width = width;
        canvas.height = height;
        // JPEG has no transparency, so put the logo on white.
        if (type === "image/jpeg") {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(bitmap, 0, 0, width, height);
        return canvas.toDataURL(type, quality);
      },
      maxSide,
      maxChars,
    );
  } finally {
    bitmap.close();
  }
}
