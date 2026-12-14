/**
 * Placeholder scenes for sites that have no photograph yet. Each site gets its
 * own stable picture, drawn from simple shapes so the web app and the PDF
 * render the same thing. Consumers must show SITE_ILLUSTRATION_LABEL with it.
 */
export const SITE_ILLUSTRATION_LABEL = "Illustration, not a site photo";

export type SceneShape =
  | { kind: "rect"; x: number; y: number; w: number; h: number; fill: string }
  | { kind: "circle"; x: number; y: number; r: number; fill: string };

export type SiteScene = { width: number; height: number; shapes: SceneShape[] };

const WIDTH = 160;
const HEIGHT = 90;
const HORIZON = 62;

const SKIES = [
  { sky: "#BFDBFE", sun: "#FDE68A", far: "#93A8C7", near: "#64789B" },
  { sky: "#FED7AA", sun: "#F97316", far: "#B98A8E", near: "#7C5A74" },
  { sky: "#DDD6FE", sun: "#F5F3FF", far: "#8B83B8", near: "#575083" },
  { sky: "#BAE6FD", sun: "#FFFFFF", far: "#8FB3C4", near: "#557F94" },
  { sky: "#FBCFE8", sun: "#FDE68A", far: "#A88BB0", near: "#6E5482" },
  { sky: "#1E293B", sun: "#E2E8F0", far: "#334155", near: "#0F172A" },
];

const CREATIVES = [
  ["#7C3AED", "#F5F3FF", "#C4B5FD"],
  ["#0F766E", "#ECFDF5", "#5EEAD4"],
  ["#B45309", "#FFFBEB", "#FCD34D"],
  ["#BE123C", "#FFF1F2", "#FDA4AF"],
  ["#1D4ED8", "#EFF6FF", "#93C5FD"],
  ["#166534", "#F0FDF4", "#86EFAC"],
];

const VEHICLES = ["#EF4444", "#F59E0B", "#10B981", "#3B82F6", "#E5E7EB", "#111827"];

function seededRandom(seed: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    state = Math.imul(state ^ seed.charCodeAt(i), 16777619) >>> 0;
  }
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x6d2b79f5) >>> 0;
    return state / 4294967296;
  };
}

const rect = (x: number, y: number, w: number, h: number, fill: string): SceneShape => ({
  kind: "rect",
  x: Math.round(x),
  y: Math.round(y),
  w: Math.round(w),
  h: Math.round(h),
  fill,
});

const circle = (x: number, y: number, r: number, fill: string): SceneShape => ({
  kind: "circle",
  x: Math.round(x),
  y: Math.round(y),
  r,
  fill,
});

function skyline(random: () => number, fill: string, base: number, tallest: number): SceneShape[] {
  const shapes: SceneShape[] = [];
  let x = 0;
  while (x < WIDTH) {
    const w = Math.min(WIDTH - x, 10 + Math.round(random() * 16));
    const h = 6 + Math.round(random() * tallest);
    shapes.push(rect(x, base - h, w, h, fill));
    x += w + 1;
  }
  return shapes;
}

function creative(random: () => number, x: number, y: number, w: number, h: number): SceneShape[] {
  const [base, ink, accent] = CREATIVES[Math.floor(random() * CREATIVES.length)]!;
  const flip = random() > 0.5;
  const textX = flip ? x + w * 0.45 : x + w * 0.1;
  return [
    rect(x, y, w, h, base!),
    circle(x + w * (flip ? 0.22 : 0.76), y + h * 0.5, Math.max(2, Math.round(Math.min(w, h) * 0.28)), accent!),
    rect(textX, y + h * 0.28, w * 0.42, Math.max(2, h * 0.14), ink!),
    rect(textX, y + h * 0.56, w * 0.3, Math.max(1, h * 0.09), ink!),
  ];
}

function structure(random: () => number, inventoryType: string): SceneShape[] {
  const type = inventoryType.toUpperCase();
  const post = "#334155";
  const x = 30 + Math.round(random() * 40);

  if (type.includes("KIOSK") || type.includes("STANDEE") || type.includes("TOTEM")) {
    const left = x + 25;
    return [
      rect(left - 2, 30, 26, 46, post),
      ...creative(random, left, 32, 22, 38),
      rect(left + 4, 76, 14, 3, post),
    ];
  }
  if (type.includes("SHELTER") || type.includes("BQS")) {
    return [
      rect(x, 42, 78, 4, post),
      rect(x + 3, 46, 3, 32, post),
      rect(x + 72, 46, 3, 32, post),
      ...creative(random, x + 44, 49, 24, 24),
      rect(x + 10, 66, 28, 3, "#92400E"),
      rect(x + 13, 69, 2, 8, post),
      rect(x + 33, 69, 2, 8, post),
    ];
  }
  if (type.includes("DIGITAL")) {
    return [
      rect(x + 20, 52, 4, 26, post),
      rect(x + 58, 52, 4, 26, post),
      rect(x, 10, 82, 44, "#020617"),
      ...creative(random, x + 3, 13, 76, 38),
      circle(x + 76, 12, 1, "#22C55E"),
    ];
  }
  if (type.includes("UNIPOLE") || type.includes("GANTRY")) {
    return [
      rect(x + 38, 42, 7, 36, post),
      rect(x + 30, 76, 23, 3, post),
      rect(x, 12, 84, 32, post),
      ...creative(random, x + 2, 14, 80, 28),
    ];
  }
  return [
    rect(x + 8, 48, 4, 30, post),
    rect(x + 66, 48, 4, 30, post),
    rect(x, 20, 78, 30, post),
    ...creative(random, x + 2, 22, 74, 26),
    rect(x + 10, 17, 6, 3, post),
    rect(x + 62, 17, 6, 3, post),
  ];
}

export function buildSiteScene(seed: string, inventoryType?: string | null): SiteScene {
  const format = inventoryType ?? "STATIC_BILLBOARD";
  const random = seededRandom(`${seed}:${format}`);
  const sky = SKIES[Math.floor(random() * SKIES.length)]!;

  const trees = Array.from({ length: 2 + Math.floor(random() * 3) }, () => {
    const x = 6 + random() * (WIDTH - 12);
    return [rect(x - 1, HORIZON + 2, 2, 9, "#78350F"), circle(x, HORIZON + 1, 5, "#3F7D58")];
  }).flat();

  const vehicleX = 4 + random() * (WIDTH - 40);
  const vehicle = VEHICLES[Math.floor(random() * VEHICLES.length)]!;

  return {
    width: WIDTH,
    height: HEIGHT,
    shapes: [
      rect(0, 0, WIDTH, HEIGHT, sky.sky),
      circle(16 + random() * (WIDTH - 32), 10 + random() * 12, 6, sky.sun),
      ...skyline(random, sky.far, HORIZON + 4, 28),
      ...skyline(random, sky.near, HORIZON + 10, 12),
      rect(0, 72, WIDTH, 6, "#CBD5E1"),
      rect(0, 78, WIDTH, 12, "#475569"),
      ...[0, 1, 2, 3, 4].map((i) => rect(8 + i * 32, 84, 14, 1, "#F8FAFC")),
      ...trees,
      ...structure(random, format),
      rect(vehicleX, 79, 22, 6, vehicle),
      rect(vehicleX + 5, 75, 11, 4, vehicle),
      circle(vehicleX + 5, 85, 2, "#020617"),
      circle(vehicleX + 17, 85, 2, "#020617"),
    ],
  };
}
