import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildMediaPlanWorkbook } from "../lib/excel-export.js";

describe("plan workbook totals", () => {
  it("adds up the site rows and shows GST like the PDF", async () => {
    const buffer = await buildMediaPlanWorkbook({
      id: "p",
      name: "Plan",
      campaignId: "c",
      totalBudget: 500_000,
      items: [{ budgetAllocated: 330_000 }, { budgetAllocated: 132_001 }],
    });
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as never);
    const rows = new Map<string, unknown>();
    workbook.getWorksheet("Summary")!.eachRow((row) => {
      rows.set(String(row.getCell(1).value), row.getCell(2).value);
    });
    expect(rows.get("Subtotal (INR)")).toBe(462_001);
    expect(rows.get("GST 18% (INR)")).toBe(83_160);
    expect(rows.get("Total incl. GST (INR)")).toBe(545_161);
    expect(rows.get("Unused budget (INR)")).toBe(37_999);
  });
});
