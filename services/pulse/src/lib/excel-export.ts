import ExcelJS from "exceljs";
import type { AtlasMediaPlan } from "./atlas-client.js";

const GST_PERCENT = 18;

/** "BUS_SHELTER" -> "Bus shelter", so clients never see database codes. */
function readableFormat(code?: string | null): string {
  const words = (code ?? "").toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export async function buildMediaPlanWorkbook(plan: AtlasMediaPlan): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Skyarc Atlas Pulse";
  workbook.created = new Date();

  const summary = workbook.addWorksheet("Summary");
  summary.columns = [
    { header: "Field", key: "field", width: 28 },
    { header: "Value", key: "value", width: 48 },
  ];
  // Totals come from the site rows themselves, so the two sheets always agree.
  const rates = plan.items.map((item) =>
    Math.round(item.budgetAllocated > 0 ? item.budgetAllocated : (item.pricing?.clientRate ?? 0))
  );
  const subtotal = rates.reduce((sum, rate) => sum + rate, 0);
  const gst = Math.round((subtotal * GST_PERCENT) / 100);
  summary.addRows([
    { field: "Plan name", value: plan.name },
    { field: "Total budget (INR)", value: plan.totalBudget ?? "" },
    { field: "Sites", value: plan.items.length },
    { field: "Subtotal (INR)", value: subtotal },
    { field: `GST ${GST_PERCENT}% (INR)`, value: gst },
    { field: "Total incl. GST (INR)", value: subtotal + gst },
    {
      field: "Unused budget (INR)",
      value: plan.totalBudget != null ? Math.max(0, plan.totalBudget - subtotal) : "",
    },
  ]);

  const sites = workbook.addWorksheet("Sites");
  sites.columns = [
    { header: "Rank", key: "rank", width: 8 },
    { header: "Site code", key: "code", width: 18 },
    { header: "Site name", key: "name", width: 36 },
    { header: "Road / corridor", key: "road", width: 24 },
    { header: "Format", key: "format", width: 22 },
    { header: "Rate (INR)", key: "rate", width: 16 },
  ];

  for (const [index, item] of plan.items.entries()) {
    const rate = rates[index]!;
    sites.addRow({
      rank: item.rank ?? "",
      code: item.location?.skyarcSiteCode ?? "",
      name: item.location?.name ?? "",
      road: item.location?.road ?? "",
      format: readableFormat(item.inventoryType),
      rate,
    });
  }

  sites.getRow(1).font = { bold: true };
  summary.getRow(1).font = { bold: true };

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function buildShareSummaryText(plan: AtlasMediaPlan, webAppUrl: string): string {
  const mix = plan.mix ?? {};
  const budget = plan.totalBudget != null ? `₹${plan.totalBudget.toLocaleString("en-IN")}` : "—";
  const allocated =
    mix.allocated != null ? `₹${Number(mix.allocated).toLocaleString("en-IN")}` : "—";
  const lines = [
    plan.name,
    `Sites: ${plan.items.length} · Budget ${budget} · Allocated ${allocated}`,
    `View plan: ${webAppUrl.replace(/\/$/, "")}/campaigns/${plan.campaignId}/plans/${plan.id}`,
  ];
  return lines.join("\n");
}
