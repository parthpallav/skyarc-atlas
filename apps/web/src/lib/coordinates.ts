/** Reading a site's position from typed or pasted text, and from the device's GPS. */
export interface Position {
  latitude: number;
  longitude: number;
}
export type Fix = Position & { accuracyM: number };

/** Above this the reading is too rough to trust without looking. */
export const GPS_WARN_M = 30;
const GPS_GOOD_M = 10;
const GPS_WAIT_MS = 15_000;

const NUMBER = "(-?\\d{1,3}(?:\\.\\d+)?)";
// A Google Maps place link holds the pin after !3d / !4d; the @ pair is only where the view is.
const PATTERNS = [`!3d${NUMBER}!4d${NUMBER}`, `[@=]${NUMBER},\\s*${NUMBER}`, `^\\(?\\s*${NUMBER}[,\\s]\\s*${NUMBER}\\s*\\)?$`];

export function parseCoordinates(text: string): Position | null {
  for (const pattern of PATTERNS) {
    const found = new RegExp(pattern).exec(text.trim());
    if (!found) continue;
    const latitude = Number(found[1]);
    const longitude = Number(found[2]);
    return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
  }
  return null;
}

export const bestFix = (current: Fix | null, next: Fix): Fix => (current && current.accuracyM <= next.accuracyM ? current : next);

/** Watches the GPS for a few seconds, since the first reading is often rough. Returns how to stop. */
export function watchPosition(onFix: (best: Fix) => void, onDone: () => void, onError: (message: string) => void): () => void {
  if (!navigator.geolocation) {
    onError("This browser cannot read your location.");
    return () => {};
  }
  let best: Fix | null = null;
  let timer = 0;
  const stop = () => {
    navigator.geolocation.clearWatch(watch);
    window.clearTimeout(timer);
  };
  const finish = () => {
    stop();
    if (best) onDone();
    else onError("No location was found. Try again outdoors.");
  };
  const watch = navigator.geolocation.watchPosition(
    ({ coords }) => {
      best = bestFix(best, { latitude: coords.latitude, longitude: coords.longitude, accuracyM: Math.round(coords.accuracy) });
      onFix(best);
      if (best.accuracyM <= GPS_GOOD_M) finish();
    },
    (error) => {
      stop();
      onError(error.code === error.PERMISSION_DENIED ? "Location access is blocked. Allow it in the browser's settings." : "Your location could not be read.");
    },
    { enableHighAccuracy: true, maximumAge: 0 },
  );
  timer = window.setTimeout(finish, GPS_WAIT_MS);
  return stop;
}
