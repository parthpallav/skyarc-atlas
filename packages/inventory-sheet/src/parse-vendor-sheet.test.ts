import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { parseVendorSheet, vendorSheetRowsToCsv } from "./parse-vendor-sheet.js";

const csv = `Webpulse Media
IID,Media Type,Area,Location,Latitude,Longitude,Card Rate
G-0029,GANTRY,Kalawad Road,Near AG Chowk,22.2738,70.7573,150000
`;

describe("parseVendorSheet", () => {
  it("reads a vendor CSV and keeps the title", async () => {
    const result = await parseVendorSheet({
      filename: "rajkot.csv",
      bytes: new TextEncoder().encode(csv).buffer,
    });
    expect(result.errors).toEqual([]);
    expect(result.vendorTitle).toBe("Webpulse Media");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.vendorMediaCode).toBe("G-0029");
    expect(result.rows[0]?.cardRateAmount).toBe(150000);
    expect(result.rows[0]?.latitude).toBeCloseTo(22.2738, 3);
  });

  it("returns no rows for an empty file", async () => {
    const result = await parseVendorSheet({
      filename: "empty.csv",
      bytes: new TextEncoder().encode("").buffer,
    });
    expect(result.rows).toEqual([]);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("leaves coordinates empty when the sheet omits them", async () => {
    const result = await parseVendorSheet({
      filename: "sites.csv",
      bytes: new TextEncoder().encode("IID,Card Rate\nN-1,90000\n").buffer,
    });
    expect(result.rows[0]?.latitude).toBeUndefined();
    expect(result.rows[0]?.longitude).toBeUndefined();
  });

  it("reads a Skyarc workbook including premium", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Inventory");
    sheet.addRow(["Skyarc Atlas Inventory Template"]);
    sheet.addRow([
      "Site Name",
      "Vendor Media Code",
      "Media Type",
      "Latitude",
      "Longitude",
      "Card Rate",
      "Premium (Y/N)",
    ]);
    sheet.addRow(["Kalawad Gantry", "G-0029", "GANTRY", 22.2738, 70.7573, 150000, "Y"]);
    const buffer = await workbook.xlsx.writeBuffer();
    const result = await parseVendorSheet({
      filename: "template.xlsx",
      bytes: buffer as ArrayBuffer,
    });
    expect(result.errors).toEqual([]);
    expect(result.rows[0]?.vendorMediaCode).toBe("G-0029");
    expect(result.rows[0]?.premium).toBe(true);
    expect(result.vendorTitle).toBeUndefined();
  });

  it("round-trips parsed rows to CSV", async () => {
    const parsed = await parseVendorSheet({
      filename: "rajkot.csv",
      bytes: new TextEncoder().encode(csv).buffer,
    });
    const again = await parseVendorSheet({
      filename: "roundtrip.csv",
      bytes: new TextEncoder().encode(vendorSheetRowsToCsv(parsed.rows, parsed.vendorTitle)).buffer,
    });
    expect(again.rows[0]?.vendorMediaCode).toBe("G-0029");
    expect(again.rows[0]?.cardRateAmount).toBe(150000);
  });
});
