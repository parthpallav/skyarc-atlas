/**
 * Cache rule for API answers passing through the web proxy.
 *
 * Everything here is specific to the signed-in person (and often money), so it
 * must never sit in a shared cache. Repeat visits are made fast inside the app
 * instead, where staleness is controlled per screen.
 */
export function apiCacheControl(method: string, upstream: string | null): string {
  if (method !== "GET" && method !== "HEAD") return "no-store";
  if (!upstream) return "private, no-store";
  return upstream.replace(/\bpublic\b/gi, "private");
}
