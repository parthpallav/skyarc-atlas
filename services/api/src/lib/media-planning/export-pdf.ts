import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import {
  buildSiteScene,
  formatInventoryType,
  formatLighting,
  isDigitalInventoryType,
  SITE_ILLUSTRATION_LABEL,
} from "@skyarc/shared";
import type { ParsedCampaignBrief } from "../ai/campaign-brief-parse.js";
import {
  artworkGuidanceForType,
  averageIndex,
  formatProposalDateLong,
  formatProposalTimestamp,
  mapFactorBarsForPdf,
  proposalBadgeForIndex,
  resolveProposalRates,
} from "./pdf-proposal.js";
import {
  briefGeography,
  briefObjective,
  cityLabel,
  planHeadline,
  siteRowLabel,
} from "./pdf-content.js";
import { campaignFlightDays, proposalTotals } from "./rates.js";

export interface MediaPlanPdfLineItem {
  rank: number | null;
  /** Seeds the illustration used when the site has no photograph. */
  locationId?: string | null;
  productCode: string;
  inventoryType: string;
  locationName: string;
  road: string | null;
  size?: string | null;
  sizeLines?: string[] | null;
  lighting?: string | null;
  dualScreen?: boolean;
  creativeBrief?: string | null;
  artworkGuidance?: string | null;
  /** @deprecated use listRate / planRate */
  clientRate?: number | null;
  listRate?: number | null;
  planRate?: number | null;
  budgetAllocated: number;
  coverImageUrl?: string | null;
  coverImageBuffer?: Buffer | null;
  photoUrls?: string[] | null;
  photoBuffers?: Array<Buffer | null> | null;
  skyarcIndex?: number | null;
  /** PREMIUM stamp — location marked premium, not Index band. */
  isPremium?: boolean;
  factorScores?: Record<string, number> | null;
  whyThisSite?: string | null;
  demandLine?: string | null;
}

export interface MediaPlanPdfInput {
  advertiserName: string;
  campaignName: string;
  planName: string;
  planLabel?: string;
  startDate?: Date | null;
  endDate?: Date | null;
  generatedAt: Date;
  totalBudget: number | null;
  /** Cities of the planned sites. */
  siteCities?: Array<string | null>;
  brief?: ParsedCampaignBrief | null;
  items: MediaPlanPdfLineItem[];
  assumptions?: string[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Match Canva sample page size (pts). */
const PAGE_SIZE: [number, number] = [810, 1012.5];
const MARGIN_X = 48;

const COLORS = {
  purple: "#7C3AED",
  purpleSoft: "#F5F3FF",
  purpleMuted: "#EDE9FE",
  ink: "#0F172A",
  muted: "#64748B",
  line: "#E2E8F0",
  white: "#FFFFFF",
  card: "#F1F5F9",
  emerald: "#22C55E",
  emeraldTrack: "#E2E8F0",
  strike: "#DC2626",
};

function fontCandidates(file: string): string[] {
  const bundled = path.resolve(__dirname, "../../../assets/fonts", file);
  return [
    bundled,
    path.resolve(process.cwd(), "assets/fonts", file),
    path.resolve(process.cwd(), "services/api/assets/fonts", file),
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    "/Library/Fonts/Arial Unicode.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
  ];
}

function resolveFont(file: string): string | null {
  for (const candidate of fontCandidates(file)) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      /* skip */
    }
  }
  return null;
}

/** Full lockup (mark + SKYARC + FIND YOUR SPOTLIGHT) for white PDF cover. */
function resolveCoverLogoPath(): string | null {
  const candidates = [
    path.resolve(__dirname, "../../../assets/brand/skyarc-logo-cover.png"),
    path.resolve(process.cwd(), "services/api/assets/brand/skyarc-logo-cover.png"),
    path.resolve(process.cwd(), "assets/brand/skyarc-logo-cover.png"),
    path.resolve(process.cwd(), "apps/web/public/brand/skyarc-logo-light.png"),
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      /* skip */
    }
  }
  return null;
}

/** Distressed PREMIUM stamp asset (already tilted in artwork). */
function resolvePremiumBadgePath(): string | null {
  const candidates = [
    path.resolve(__dirname, "../../../assets/brand/premium-badge.png"),
    path.resolve(process.cwd(), "services/api/assets/brand/premium-badge.png"),
    path.resolve(process.cwd(), "assets/brand/premium-badge.png"),
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      /* skip */
    }
  }
  return null;
}

/** Indian Rupee with en-IN grouping — requires Unicode font (Noto / Arial Unicode). */
export function formatInrPdf(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  return `₹${n.toLocaleString("en-IN")}`;
}

function formatInrPlain(amount: number): string {
  return Math.round(Number(amount) || 0).toLocaleString("en-IN");
}

function formatDateIn(d?: Date | null): string {
  if (!d) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

async function fetchImageBuffer(url?: string | null): Promise<Buffer | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) return null;
    const ctype = res.headers.get("content-type") ?? "";
    if (!ctype.includes("image") && !url.match(/\.(jpe?g|png|webp)(\?|$)/i)) {
      return null;
    }
    const ab = await res.arrayBuffer();
    return Buffer.from(ab);
  } catch {
    return null;
  }
}

function registerFonts(doc: PDFKit.PDFDocument): { regular: string; bold: string } {
  const regularPath = resolveFont("NotoSans-Regular.ttf");
  const boldPath = resolveFont("NotoSans-Bold.ttf") ?? regularPath;

  if (regularPath) {
    doc.registerFont("PlanSans", regularPath);
    doc.registerFont("PlanSans-Bold", boldPath ?? regularPath);
    return { regular: "PlanSans", bold: "PlanSans-Bold" };
  }

  return { regular: "Helvetica", bold: "Helvetica-Bold" };
}

type Fonts = { regular: string; bold: string };

function campaignDisplayName(input: MediaPlanPdfInput): string {
  return `${input.advertiserName} · ${input.campaignName}`.replace(/\s+/g, " ").trim();
}

function drawPurpleHeader(
  doc: PDFKit.PDFDocument,
  fonts: Fonts,
  rightTitle: string,
  timestamp: string
) {
  const w = doc.page.width;
  doc.rect(0, 0, w, 64).fill(COLORS.purple);
  doc.fillColor(COLORS.white).font(fonts.bold).fontSize(13).text("SKYARC ATLAS", MARGIN_X, 16, {
    width: 280,
  });
  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#E9D5FF")
    .text("Media plan proposal", MARGIN_X, 34, { width: 280 });
  doc
    .font(fonts.bold)
    .fontSize(10)
    .fillColor(COLORS.white)
    .text(rightTitle, w / 2, 16, { width: w / 2 - MARGIN_X, align: "right" });
  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor("#E9D5FF")
    .text(timestamp, w / 2, 34, { width: w / 2 - MARGIN_X, align: "right" });
}

function drawCover(doc: PDFKit.PDFDocument, fonts: Fonts, input: MediaPlanPdfInput, stamp: string) {
  const w = doc.page.width;
  const h = doc.page.height;
  doc.rect(0, 0, w, 28).fill(COLORS.purple);

  // Center official Skyarc lockup — scale by WIDTH only so aspect ratio never stretches.
  const logo = resolveCoverLogoPath();
  const logoW = 300;
  const logoAspect = 1084 / 388; // skyarc-logo-cover.png native ratio
  const logoH = logoW / logoAspect;
  const logoX = (w - logoW) / 2;
  const logoY = h * 0.28;
  if (logo) {
    try {
      doc.image(logo, logoX, logoY, { width: logoW });
    } catch {
      doc
        .font(fonts.bold)
        .fontSize(28)
        .fillColor(COLORS.ink)
        .text("SKYARC", 0, logoY + 24, { width: w, align: "center" });
    }
  } else {
    doc
      .font(fonts.bold)
      .fontSize(28)
      .fillColor(COLORS.ink)
      .text("SKYARC", 0, logoY + 24, { width: w, align: "center" });
  }

  const belowLogo = logoY + logoH + 28;
  doc
    .font(fonts.regular)
    .fontSize(16)
    .fillColor(COLORS.ink)
    .text("Media Plan Proposal", 0, belowLogo, { width: w, align: "center" });

  doc
    .font(fonts.bold)
    .fontSize(18)
    .fillColor(COLORS.ink)
    .text(campaignDisplayName(input), MARGIN_X, belowLogo + 40, {
      width: w - MARGIN_X * 2,
      align: "center",
    });

  doc
    .font(fonts.regular)
    .fontSize(11)
    .fillColor(COLORS.muted)
    .text(stamp, 0, belowLogo + 90, { width: w, align: "center" });
}

function roundedCard(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  fill = COLORS.card
) {
  doc.roundedRect(x, y, w, h, 10).fill(fill);
}

function drawSummary(
  doc: PDFKit.PDFDocument,
  fonts: Fonts,
  input: MediaPlanPdfInput,
  items: Array<MediaPlanPdfLineItem & { photoBuffers: Array<Buffer | null> }>,
  stamp: string
) {
  const display = campaignDisplayName(input);
  drawPurpleHeader(doc, fonts, display, stamp);

  let y = 88;
  const contentW = doc.page.width - MARGIN_X * 2;

  doc.font(fonts.regular).fontSize(10).fillColor(COLORS.muted).text("Prepared for", MARGIN_X, y);
  y = doc.y + 4;
  doc.font(fonts.bold).fontSize(20).fillColor(COLORS.ink).text(display, MARGIN_X, y, {
    width: contentW,
  });
  y = doc.y + 14;

  const avg = averageIndex(items.map((i) => i.skyarcIndex));
  const corridors = new Set(
    items.map((i) => i.road?.trim().toLowerCase()).filter(Boolean)
  ).size;
  doc
    .font(fonts.regular)
    .fontSize(13)
    .fillColor(COLORS.ink)
    .text(planHeadline({ sites: items.length, corridors, averageIndex: avg }), MARGIN_X, y, {
      width: contentW,
    });
  y = doc.y + 18;

  const siteAmounts = items.map((item) => {
    const rates = resolveProposalRates({
      listRate: item.listRate ?? item.clientRate,
      planRate: item.planRate ?? item.budgetAllocated,
      fallback: item.clientRate ?? item.budgetAllocated,
    });
    return rates.planRate;
  });
  const totals = proposalTotals(siteAmounts);

  const cardGap = 14;
  const cardW = (contentW - cardGap * 2) / 3;
  const cardH = 72;
  const cards: Array<{ label: string; value: string; money?: boolean }> = [
    { label: "INVESTMENT (EXCL. GST)", value: formatInrPdf(totals.subtotal), money: true },
    { label: "SITES", value: String(items.length) },
    {
      label: "On AIR",
      value:
        input.startDate || input.endDate
          ? `${formatDateIn(input.startDate)} – ${formatDateIn(input.endDate)}`
          : "Dates on request",
    },
  ];
  cards.forEach((card, i) => {
    const x = MARGIN_X + i * (cardW + cardGap);
    roundedCard(doc, x, y, cardW, cardH);
    doc
      .font(fonts.regular)
      .fontSize(9)
      .fillColor(COLORS.purple)
      .text(card.label, x + 14, y + 14, { width: cardW - 28 });
    doc
      .font(card.money ? fonts.regular : fonts.bold)
      .fontSize(card.label === "On AIR" ? 11 : 16)
      .fillColor(COLORS.ink)
      .text(card.value, x + 14, y + 34, { width: cardW - 28 });
  });
  y += cardH + 20;

  const durationDays =
    input.startDate && input.endDate
      ? campaignFlightDays(input.startDate, input.endDate)
      : (input.brief?.durationDays ?? null);

  const details: Array<[string, string]> = [
    ["Campaign", input.campaignName],
    ["City", cityLabel(input.siteCities ?? [], input.brief)],
    ["Budget", input.totalBudget != null ? formatInrPdf(input.totalBudget) : "—"],
    ["Objective", briefObjective(input.brief)],
    ["Locations / Corridors", briefGeography(input.brief)],
    ["Duration", durationDays != null ? `${durationDays} days` : "—"],
    [
      "Generated on",
      stamp,
    ],
  ];

  const boxH = 28 + details.length * 22;
  roundedCard(doc, MARGIN_X, y, contentW, boxH);
  let dy = y + 14;
  doc.font(fonts.bold).fontSize(11).fillColor(COLORS.ink).text("Campaign", MARGIN_X + 16, dy);
  dy += 20;
  for (const [label, value] of details) {
    doc.font(fonts.regular).fontSize(9).fillColor(COLORS.muted).text(label, MARGIN_X + 16, dy, {
      width: 150,
    });
    doc
      .font(fonts.regular)
      .fontSize(10)
      .fillColor(COLORS.ink)
      .text(value, MARGIN_X + 170, dy, { width: contentW - 200 });
    dy += 22;
  }
  y = y + boxH + 22;

  /** Starts a continuation page when the next block would not fit. */
  const ensureSpace = (needed: number) => {
    if (y + needed <= doc.page.height - 48) return;
    doc.addPage({ size: PAGE_SIZE, margin: 0 });
    drawPurpleHeader(doc, fonts, display, stamp);
    y = 88;
  };

  ensureSpace(90);
  doc.font(fonts.bold).fontSize(12).fillColor(COLORS.ink).text("Site mix at a glance", MARGIN_X, y);
  y = doc.y + 10;

  doc.font(fonts.bold).fontSize(8).fillColor(COLORS.muted);
  doc.text("#", MARGIN_X, y, { width: 28 });
  doc.text("Site", MARGIN_X + 28, y, { width: 300 });
  doc.text("Format", MARGIN_X + 340, y, { width: 160 });
  doc.text("Investment", MARGIN_X + contentW - 110, y, { width: 110, align: "right" });
  y += 12;
  doc
    .strokeColor(COLORS.line)
    .lineWidth(0.75)
    .moveTo(MARGIN_X, y)
    .lineTo(MARGIN_X + contentW, y)
    .stroke();
  y += 8;

  for (const [idx, item] of items.entries()) {
    ensureSpace(20);
    const rates = resolveProposalRates({
      listRate: item.listRate ?? item.clientRate,
      planRate: item.planRate ?? item.budgetAllocated,
      fallback: item.clientRate ?? item.budgetAllocated,
    });
    const oneLine = { height: 12, ellipsis: true };
    doc.font(fonts.regular).fontSize(9).fillColor(COLORS.ink);
    doc.text(String(item.rank ?? idx + 1), MARGIN_X, y, { width: 28 });
    doc.text(siteRowLabel(item.productCode, item.locationName, item.road), MARGIN_X + 28, y, {
      width: 300,
      ...oneLine,
    });
    doc.text(formatInventoryType(item.inventoryType), MARGIN_X + 340, y, {
      width: 160,
      ...oneLine,
    });
    doc.text(formatInrPdf(rates.planRate), MARGIN_X + contentW - 110, y, {
      width: 110,
      align: "right",
    });
    y += 18;
  }

  y += 6;
  ensureSpace(80);
  doc
    .strokeColor(COLORS.line)
    .moveTo(MARGIN_X, y)
    .lineTo(MARGIN_X + contentW, y)
    .stroke();
  y += 10;
  const totalRow = (label: string, amount: number, strong: boolean) => {
    doc
      .font(strong ? fonts.bold : fonts.regular)
      .fontSize(strong ? 12 : 10)
      .fillColor(strong ? COLORS.ink : COLORS.muted)
      .text(label, MARGIN_X, y, { width: 300 })
      .text(formatInrPdf(amount), MARGIN_X + contentW - 160, y, { width: 160, align: "right" });
    y += strong ? 22 : 17;
  };
  totalRow("Subtotal", totals.subtotal, false);
  totalRow(`GST (${totals.gstPercent}%)`, totals.gst, false);
  totalRow("Total payable incl. GST", totals.total, true);

  ensureSpace(110);
  y += 14;
  doc.font(fonts.bold).fontSize(11).fillColor(COLORS.ink).text("Notes", MARGIN_X, y);
  y = doc.y + 6;
  const notes =
    input.assumptions?.length
      ? input.assumptions
      : [
          "Prices are for the full flight, in Indian Rupees (₹).",
          "Printing, mounting and power are extra unless stated in the commercial agreement.",
        ];
  doc.font(fonts.regular).fontSize(9).fillColor(COLORS.muted);
  for (const line of notes) {
    doc.text(`•  ${line}`, MARGIN_X, doc.y, { width: contentW, lineGap: 2 });
  }
}


/** PREMIUM stamp from brand asset (proportions preserved; artwork already tilted). */
function drawPremiumBadge(doc: PDFKit.PDFDocument, _fonts: Fonts, x: number, y: number) {
  const badgePath = resolvePremiumBadgePath();
  // Template size relative to photo strip (~92–110pt wide)
  const bw = 110;
  const bh = 44;
  if (badgePath) {
    try {
      doc.image(badgePath, x - bw / 2, y - bh / 2, {
        fit: [bw, bh],
        align: "center",
        valign: "center",
      });
      return;
    } catch {
      /* fall through to vector sticker */
    }
  }
  // Fallback vector sticker if asset missing
  doc.save();
  doc.translate(x, y);
  doc.rotate(-14);
  doc.roundedRect(-bw / 2, -bh / 2, bw, bh * 0.6, 5).fill(COLORS.purple);
  doc
    .roundedRect(-bw / 2 + 2.5, -bh / 2 + 2.5, bw - 5, bh * 0.6 - 5, 3.5)
    .lineWidth(1.75)
    .strokeColor(COLORS.white)
    .stroke();
  doc
    .font(_fonts.bold)
    .fontSize(10)
    .fillColor(COLORS.white)
    .text("PREMIUM", -bw / 2, -5, { width: bw, align: "center" });
  doc.restore();
}

function drawCheckmark(doc: PDFKit.PDFDocument, x: number, y: number, size = 12) {
  doc.save();
  doc
    .lineWidth(2.2)
    .lineCap("round")
    .lineJoin("round")
    .strokeColor(COLORS.emerald);
  doc
    .moveTo(x, y + size * 0.45)
    .lineTo(x + size * 0.35, y + size * 0.85)
    .lineTo(x + size, y)
    .stroke();
  doc.restore();
}

/** Vector stand-in for a missing photograph, always captioned as such. */
function drawSiteIllustration(
  doc: PDFKit.PDFDocument,
  fonts: Fonts,
  item: MediaPlanPdfLineItem,
  x: number,
  y: number,
  boxW: number,
  boxH: number
) {
  const scene = buildSiteScene(item.locationId ?? item.productCode, item.inventoryType);
  const captionH = 18;
  const scale = Math.min(boxW / scene.width, (boxH - captionH) / scene.height);
  const left = x + (boxW - scene.width * scale) / 2;
  doc.save();
  doc.translate(left, y).scale(scale);
  doc.rect(0, 0, scene.width, scene.height).clip();
  for (const shape of scene.shapes) {
    if (shape.kind === "rect") doc.rect(shape.x, shape.y, shape.w, shape.h).fill(shape.fill);
    else doc.circle(shape.x, shape.y, shape.r).fill(shape.fill);
  }
  doc.restore();
  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor(COLORS.muted)
    .text(SITE_ILLUSTRATION_LABEL, x, y + boxH - 13, { width: boxW, align: "center" });
}

function drawSitePage(
  doc: PDFKit.PDFDocument,
  fonts: Fonts,
  input: MediaPlanPdfInput,
  item: MediaPlanPdfLineItem & { photoBuffers: Array<Buffer | null> },
  stamp: string
) {
  const display = campaignDisplayName(input);
  drawPurpleHeader(doc, fonts, display, stamp);

  let y = 78;
  const contentW = doc.page.width - MARGIN_X * 2;
  const photos = (item.photoBuffers ?? []).filter((b): b is Buffer => Boolean(b));
  const photoCount = Math.max(1, Math.min(3, photos.length || 1));
  const gap = 12;
  // Match Canva template: tall photo strip, ~28% of page height
  const photoH = Math.min(268, doc.page.height * 0.265);
  const photoW = (contentW - gap * (photoCount - 1)) / photoCount;
  const photoTop = y;

  for (let i = 0; i < photoCount; i++) {
    const x = MARGIN_X + i * (photoW + gap);
    roundedCard(doc, x, y, photoW, photoH, COLORS.card);
    const buf = photos[i];
    if (buf) {
      try {
        doc.image(buf, x, y, { fit: [photoW, photoH], align: "center", valign: "center" });
        doc.roundedRect(x, y, photoW, photoH, 10).lineWidth(0.5).strokeColor(COLORS.line).stroke();
      } catch {
        /* leave grey card */
      }
    } else if (i === 0) {
      drawSiteIllustration(doc, fonts, item, x, y, photoW, photoH);
    }
  }

  const badge = proposalBadgeForIndex(item.skyarcIndex);
  if (item.isPremium === true) {
    // Overlap bottom-left of first photo (template sticker placement)
    drawPremiumBadge(doc, fonts, MARGIN_X + 42, photoTop + photoH - 18);
  }

  y += photoH + 16;

  doc.font(fonts.regular).fontSize(10).fillColor(COLORS.purple).text(item.productCode, MARGIN_X, y);
  y = doc.y + 6;
  const title = item.road
    ? `${item.locationName}${item.locationName.includes(item.road) ? "" : ` — ${item.road}`}`
    : item.locationName;
  doc.font(fonts.bold).fontSize(18).fillColor(COLORS.ink).text(title, MARGIN_X, y, {
    width: contentW,
  });
  y = doc.y + 16;

  const rates = resolveProposalRates({
    listRate: item.listRate ?? item.clientRate,
    planRate: item.planRate ?? item.budgetAllocated,
    fallback: item.clientRate ?? item.budgetAllocated,
  });
  const digital = isDigitalInventoryType(item.inventoryType);
  const dual =
    item.dualScreen === true ||
    (digital && (item.sizeLines?.length ?? 0) >= 2);
  const mediaLabel = formatInventoryType(item.inventoryType);
  const sizeLines =
    item.sizeLines?.length
      ? item.sizeLines
      : item.size
        ? [item.size]
        : ["—"];

  const specW = (contentW - gap * 3) / 4;
  const specH = 84;
  const specs: Array<{ label: string; draw: (x: number, top: number) => void }> = [
    {
      label: "Media Type",
      draw: (x, top) => {
        doc.font(fonts.bold).fontSize(10).fillColor(COLORS.ink).text(mediaLabel, x + 10, top + 28, {
          width: specW - 20,
        });
        if (dual) {
          doc
            .roundedRect(x + 10, top + 48, 78, 16, 8)
            .fill(COLORS.purpleMuted);
          doc
            .font(fonts.bold)
            .fontSize(8)
            .fillColor(COLORS.purple)
            .text("Dual Screen", x + 10, top + 51, { width: 78, align: "center" });
        }
      },
    },
    {
      label: "Size",
      draw: (x, top) => {
        let ty = top + 28;
        for (const line of sizeLines.slice(0, 2)) {
          doc.roundedRect(x + 8, ty - 2, specW - 16, 16, 4).fill(COLORS.purpleMuted);
          doc
            .font(fonts.regular)
            .fontSize(9)
            .fillColor(COLORS.ink)
            .text(line, x + 12, ty, { width: specW - 24 });
          ty += 20;
        }
      },
    },
    {
      label: "Lighting",
      draw: (x, top) => {
        doc
          .font(fonts.bold)
          .fontSize(11)
          .fillColor(COLORS.ink)
          .text(formatLighting(item.lighting) ?? "—", x + 10, top + 32, {
            width: specW - 20,
          });
      },
    },
    {
      label: "Investment",
      draw: (x, top) => {
        if (rates.showStrike && rates.listRate != null) {
          const struck = formatInrPlain(rates.listRate);
          doc
            .font(fonts.regular)
            .fontSize(10)
            .fillColor(COLORS.strike)
            .text(struck, x + 10, top + 26, { width: (specW - 20) / 2 });
          // strike line
          const tw = doc.widthOfString(struck);
          doc
            .strokeColor(COLORS.strike)
            .lineWidth(1)
            .moveTo(x + 10, top + 32)
            .lineTo(x + 10 + tw, top + 32)
            .stroke();
          doc
            .font(fonts.bold)
            .fontSize(12)
            .fillColor(COLORS.ink)
            .text(formatInrPlain(rates.planRate), x + 10 + (specW - 20) / 2, top + 24, {
              width: (specW - 20) / 2,
            });
          doc
            .font(fonts.regular)
            .fontSize(7)
            .fillColor(COLORS.muted)
            .text("Actual", x + 10, top + 44, { width: (specW - 20) / 2 });
          doc.text("Discounted", x + 10 + (specW - 20) / 2, top + 44, {
            width: (specW - 20) / 2,
          });
        } else {
          doc
            .font(fonts.bold)
            .fontSize(13)
            .fillColor(COLORS.ink)
            .text(formatInrPdf(rates.planRate), x + 10, top + 32, { width: specW - 20 });
        }
      },
    },
  ];

  specs.forEach((spec, i) => {
    const x = MARGIN_X + i * (specW + gap);
    roundedCard(doc, x, y, specW, specH);
    doc
      .font(fonts.regular)
      .fontSize(8)
      .fillColor(COLORS.purple)
      .text(spec.label, x + 10, y + 10, { width: specW - 20 });
    spec.draw(x, y);
  });
  y += specH + 22;

  const bars = mapFactorBarsForPdf(item.factorScores);
  const barAreaW = contentW * 0.58;
  const rankingX = MARGIN_X + barAreaW + 16;
  const rankingW = contentW - barAreaW - 16;
  let by = y;
  for (const bar of bars) {
    doc.font(fonts.regular).fontSize(10).fillColor(COLORS.ink).text(bar.label, MARGIN_X, by, {
      width: 86,
    });
    const trackX = MARGIN_X + 92;
    const trackW = barAreaW - 148;
    doc.roundedRect(trackX, by + 4, trackW, 9, 4.5).fill(COLORS.emeraldTrack);
    const fillW = Math.max(2, (trackW * bar.score) / 100);
    doc.roundedRect(trackX, by + 4, fillW, 9, 4.5).fill(COLORS.emerald);
    // ASCII "%" — reliable with Noto subset (avoid fancy glyphs)
    const pct = `${Math.round(bar.score)}%`;
    doc
      .font(fonts.regular)
      .fontSize(10)
      .fillColor(COLORS.muted)
      .text(pct, trackX + trackW + 8, by, { width: 42 });
    by += 24;
  }

  if (item.skyarcIndex != null && Number.isFinite(item.skyarcIndex)) {
    const overall = Math.round(item.skyarcIndex);
    doc
      .font(fonts.regular)
      .fontSize(10)
      .fillColor(COLORS.muted)
      .text("Overall Ranking", rankingX, y, { width: rankingW, align: "center" });
    doc
      .font(fonts.bold)
      .fontSize(42)
      .fillColor(COLORS.purple)
      .text(`${overall}%`, rankingX, y + 20, { width: rankingW, align: "center" });
    if (badge) {
      const labelY = y + 78;
      doc
        .font(fonts.bold)
        .fontSize(13)
        .fillColor(COLORS.ink)
        .text(badge.label, rankingX, labelY, { width: rankingW - 18, align: "center" });
      // Drawn checkmark (font glyphs like ✓ often missing in embedded subsets)
      const labelWidth = doc.widthOfString(badge.label);
      const checkX = rankingX + rankingW / 2 + labelWidth / 2 + 4;
      drawCheckmark(doc, checkX, labelY + 2, 11);
    }
  }

  y = Math.max(by, y + 100) + 16;

  const artwork =
    item.artworkGuidance?.trim() ||
    artworkGuidanceForType(item.inventoryType, {
      dualScreen: dual,
      widthFt: null,
      heightFt: null,
    });

  const artH = 70;
  roundedCard(doc, MARGIN_X, y, contentW, artH);
  doc
    .font(fonts.bold)
    .fontSize(11)
    .fillColor(COLORS.ink)
    .text("Artwork guidance", MARGIN_X + 14, y + 12);
  doc
    .font(fonts.regular)
    .fontSize(9)
    .fillColor(COLORS.muted)
    .text(artwork, MARGIN_X + 14, y + 30, { width: contentW - 28, lineGap: 2 });
}

export async function buildMediaPlanPdf(input: MediaPlanPdfInput): Promise<Buffer> {
  const items = await Promise.all(
    input.items.map(async (item) => {
      const urls =
        item.photoUrls?.filter(Boolean).slice(0, 3) ??
        (item.coverImageUrl ? [item.coverImageUrl] : []);
      let photoBuffers = item.photoBuffers ?? null;
      if (!photoBuffers?.length) {
        if (item.coverImageBuffer) {
          photoBuffers = [item.coverImageBuffer];
        } else {
          photoBuffers = await Promise.all(urls.map((u) => fetchImageBuffer(u)));
        }
      }
      return { ...item, photoBuffers: photoBuffers ?? [] };
    })
  );

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: PAGE_SIZE,
      margin: 0,
      autoFirstPage: true,
      info: {
        Title: input.planName,
        Author: "Skyarc Atlas",
        Subject: `Media plan for ${input.advertiserName}`,
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const fonts = registerFonts(doc);
    const time = formatProposalTimestamp(input.generatedAt).split(" | ")[1] ?? "";
    const stamp = `${formatProposalDateLong(input.generatedAt)}, ${time}`;

    drawCover(doc, fonts, input, stamp);

    doc.addPage({ size: PAGE_SIZE, margin: 0 });
    drawSummary(doc, fonts, input, items, stamp);

    for (const item of items) {
      doc.addPage({ size: PAGE_SIZE, margin: 0 });
      drawSitePage(doc, fonts, input, item, stamp);
    }

    doc.end();
  });
}
