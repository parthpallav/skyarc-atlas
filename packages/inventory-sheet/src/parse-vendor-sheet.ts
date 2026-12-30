import ExcelJS from "exceljs";

export interface VendorSheetRow {
  name: string;
  vendorMediaCode?: string;
  area?: string;
  locationDescription?: string;
  city?: string;
  district?: string;
  state?: string;
  latitude?: number;
  longitude?: number;
  mediaType?: string;
  widthFt?: number;
  heightFt?: number;
  sqft?: number;
  lightingType?: string;
  cardRateAmount?: number;
  discountedRateAmount?: number;
  premium?: boolean;
}

export interface VendorSheetParseResult {
  vendorTitle?: string;
  rows: VendorSheetRow[];
  errors: string[];
}

const HEADER_ALIASES: Record<string, keyof ColumnMap> = {
  "site name": "siteName",
  name: "siteName",
  site: "siteName",
  "media type": "mediaType",
  type: "mediaType",
  media: "mediaType",
  iid: "vendorMediaCode",
  "inventory id": "vendorMediaCode",
  id: "vendorMediaCode",
  "site id": "vendorMediaCode",
  "media code": "vendorMediaCode",
  "vendor code": "vendorMediaCode",
  "vendor media code": "vendorMediaCode",
  "hoarding no": "vendorMediaCode",
  district: "district",
  city: "city",
  state: "state",
  area: "area",
  "area / corridor": "area",
  location: "location",
  "location description": "location",
  "site description": "location",
  "site location": "location",
  lat: "latitude",
  latitude: "latitude",
  long: "longitude",
  longitude: "longitude",
  lng: "longitude",
  w: "width",
  width: "width",
  "width (ft)": "width",
  "w(ft)": "width",
  h: "height",
  height: "height",
  "height (ft)": "height",
  "h(ft)": "height",
  sqft: "sqft",
  "sq.ft": "sqft",
  "total sqft": "sqft",
  "area (sqft)": "sqft",
  light: "lighting",
  lighting: "lighting",
  illumination: "lighting",
};

type ColumnMap = {
  siteName?: number;
  mediaType?: number;
  vendorMediaCode?: number;
  district?: number;
  city?: number;
  state?: number;
  area?: number;
  location?: number;
  latitude?: number;
  longitude?: number;
  width?: number;
  height?: number;
  size?: number;
  sqft?: number;
  lighting?: number;
  cardRate?: number;
  discountedRate?: number;
  premium?: number;
};

function cellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText.map((part: { text?: string }) => part?.text || "").join("").trim();
    }
    if (obj.text != null) return String(obj.text).trim();
    if (obj.result != null) return String(obj.result).trim();
  }
  return String(value).trim();
}

function parseNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = cellText(value).replace(/[^0-9.-]+/g, "");
  if (!text) return undefined;
  const num = Number(text);
  return Number.isFinite(num) ? num : undefined;
}

function parseDimensions(size: string): { width?: number; height?: number } {
  const parts = size.toLowerCase().split(/[x*×]/);
  if (parts.length !== 2) return {};
  const width = parseNumber(parts[0]);
  const height = parseNumber(parts[1]);
  if (width && height) return { width, height };
  return {};
}

function parsePremium(raw: string): boolean | undefined {
  const value = raw.trim().toLowerCase();
  if (!value) return undefined;
  if (["y", "yes", "true", "1", "premium"].includes(value)) return true;
  if (["n", "no", "false", "0"].includes(value)) return false;
  return undefined;
}

function mapHeader(row: unknown[]): ColumnMap {
  const map: ColumnMap = {};
  row.forEach((cell, index) => {
    const norm = cellText(cell).toLowerCase();
    if (!norm) return;
    const alias = HEADER_ALIASES[norm];
    if (alias) {
      map[alias] = index;
      return;
    }
    if (norm.startsWith("size") || norm.startsWith("dimension")) map.size = index;
    else if (norm.includes("card rate")) map.cardRate = index;
    else if (norm.includes("discounted")) map.discountedRate = index;
    else if (norm.startsWith("premium")) map.premium = index;
  });
  return map;
}

function looksLikeHeader(row: unknown[]): boolean {
  const cells = row.map((cell) => cellText(cell).toLowerCase());
  return cells.some(
    (cell) =>
      cell === "media type" ||
      cell === "sqft" ||
      cell === "card rate" ||
      cell.includes("card rate") ||
      cell === "iid" ||
      cell === "site name" ||
      cell === "vendor media code" ||
      cell.startsWith("premium")
  );
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((value) => value.trim() !== ""));
}

async function workbookRows(bytes: ArrayBuffer): Promise<unknown[][]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];
  const rows: unknown[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const values = row.values as unknown[];
    rows.push(Array.isArray(values) ? values.slice(1) : []);
  });
  return rows;
}

function isWorkbook(filename: string, bytes: ArrayBuffer): boolean {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) return true;
  const head = new Uint8Array(bytes.slice(0, 2));
  return head[0] === 0x50 && head[1] === 0x4b;
}

function vendorTitleFrom(rows: unknown[][], headerIndex: number): string | undefined {
  for (let i = 0; i < headerIndex; i++) {
    const first = cellText(rows[i]?.[0]);
    const lower = first.toLowerCase();
    if (
      first.length > 3 &&
      !lower.startsWith("date") &&
      !lower.startsWith("project") &&
      !lower.startsWith("available") &&
      !lower.startsWith("to,") &&
      !lower.startsWith("sr") &&
      !lower.includes("skyarc atlas inventory") &&
      !lower.includes("skyarc inventory template") &&
      !lower.startsWith("fill one row")
    ) {
      return first;
    }
  }
  return undefined;
}

function rowFrom(raw: unknown[], columns: ColumnMap, index: number): VendorSheetRow | null {
  if (!raw.some((cell) => cellText(cell) !== "")) return null;
  const code = columns.vendorMediaCode != null ? cellText(raw[columns.vendorMediaCode]) : "";
  const area = columns.area != null ? cellText(raw[columns.area]) : "";
  const location = columns.location != null ? cellText(raw[columns.location]) : "";
  const explicitName = columns.siteName != null ? cellText(raw[columns.siteName]) : "";
  const name =
    explicitName ||
    (code ? `${code} - ${area || location || "Billboard Site"}` : `${area || location || "Site"} #${index}`);
  let widthFt = columns.width != null ? parseNumber(raw[columns.width]) : undefined;
  let heightFt = columns.height != null ? parseNumber(raw[columns.height]) : undefined;
  if ((!widthFt || !heightFt) && columns.size != null) {
    const dims = parseDimensions(cellText(raw[columns.size]));
    widthFt = widthFt || dims.width;
    heightFt = heightFt || dims.height;
  }
  const sqft =
    columns.sqft != null
      ? parseNumber(raw[columns.sqft])
      : widthFt && heightFt
        ? widthFt * heightFt
        : undefined;
  return {
    name,
    vendorMediaCode: code || undefined,
    area: area || undefined,
    locationDescription: location || undefined,
    city: columns.city != null ? cellText(raw[columns.city]) || undefined : undefined,
    district: columns.district != null ? cellText(raw[columns.district]) || undefined : undefined,
    state: columns.state != null ? cellText(raw[columns.state]) || undefined : undefined,
    latitude: columns.latitude != null ? parseNumber(raw[columns.latitude]) : undefined,
    longitude: columns.longitude != null ? parseNumber(raw[columns.longitude]) : undefined,
    mediaType: columns.mediaType != null ? cellText(raw[columns.mediaType]) || undefined : undefined,
    widthFt,
    heightFt,
    sqft,
    lightingType: columns.lighting != null ? cellText(raw[columns.lighting]) || undefined : undefined,
    cardRateAmount: columns.cardRate != null ? parseNumber(raw[columns.cardRate]) : undefined,
    discountedRateAmount:
      columns.discountedRate != null ? parseNumber(raw[columns.discountedRate]) : undefined,
    premium: columns.premium != null ? parsePremium(cellText(raw[columns.premium])) : undefined,
  };
}

export async function parseVendorSheet(input: {
  filename: string;
  bytes: ArrayBuffer;
}): Promise<VendorSheetParseResult> {
  let table: unknown[][] = [];
  try {
    if (isWorkbook(input.filename, input.bytes)) {
      table = await workbookRows(input.bytes);
    } else {
      table = parseCsv(new TextDecoder().decode(input.bytes));
    }
  } catch {
    return { rows: [], errors: ["The file could not be read as a CSV or Excel sheet."] };
  }

  if (table.length === 0) {
    return { rows: [], errors: ["The sheet is empty."] };
  }

  const headerIndex = table.findIndex((row, index) => index < 25 && looksLikeHeader(row));
  if (headerIndex < 0) {
    return {
      rows: [],
      errors: [
        "This sheet doesn’t match a supported layout. Use the Skyarc template or a vendor sheet with site codes and rates.",
      ],
    };
  }

  const columns = mapHeader(table[headerIndex] || []);
  const rows: VendorSheetRow[] = [];
  for (let i = headerIndex + 1; i < table.length; i++) {
    const parsed = rowFrom(table[i] || [], columns, i);
    if (parsed) rows.push(parsed);
  }

  if (rows.length === 0) {
    return {
      vendorTitle: vendorTitleFrom(table, headerIndex),
      rows: [],
      errors: ["No inventory rows were found under the header."],
    };
  }

  return {
    vendorTitle: vendorTitleFrom(table, headerIndex),
    rows,
    errors: [],
  };
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function vendorSheetRowsToCsv(rows: VendorSheetRow[], vendorTitle?: string): string {
  const header = [
    "Site Name",
    "Vendor Media Code",
    "Media Type",
    "Area",
    "Location",
    "Latitude",
    "Longitude",
    "Width (ft)",
    "Height (ft)",
    "SQFT",
    "Lighting",
    "Card Rate",
    "Discounted Rate",
    "City",
    "District",
    "State",
    "Premium (Y/N)",
  ];
  const lines = [];
  if (vendorTitle) lines.push(csvEscape(vendorTitle));
  lines.push(header.join(","));
  for (const row of rows) {
    lines.push(
      [
        row.name,
        row.vendorMediaCode ?? "",
        row.mediaType ?? "",
        row.area ?? "",
        row.locationDescription ?? "",
        row.latitude ?? "",
        row.longitude ?? "",
        row.widthFt ?? "",
        row.heightFt ?? "",
        row.sqft ?? "",
        row.lightingType ?? "",
        row.cardRateAmount ?? "",
        row.discountedRateAmount ?? "",
        row.city ?? "",
        row.district ?? "",
        row.state ?? "",
        row.premium == null ? "" : row.premium ? "Y" : "N",
      ]
        .map((value) => csvEscape(String(value)))
        .join(",")
    );
  }
  return lines.join("\n");
}
