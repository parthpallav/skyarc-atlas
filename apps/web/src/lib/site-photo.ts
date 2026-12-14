/**
 * The photo to show for a site. Stored photos are hidden for now, so every
 * screen draws the labelled illustration instead. Nothing is deleted: set
 * NEXT_PUBLIC_SHOW_SITE_PHOTOS=true to show them again.
 */
export function sitePhoto(url: string | null | undefined): string | null {
  return process.env.NEXT_PUBLIC_SHOW_SITE_PHOTOS === "true" ? (url ?? null) : null;
}
