"use client";

import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet } from "lucide-react";
import { createWebApiClient } from "@/lib/api";

const STATUS_LABEL: Record<string, string> = {
  applied: "Applied",
  held_unmatched: "Waiting for Skyarc to link this number",
  held_mismatch: "Held for vendor-name review",
  rejected_empty: "No site rows found",
  failed: "Failed",
};

export function VendorSheetUploads() {
  const { data, isLoading } = useQuery({
    queryKey: ["vendor-sheet-uploads"],
    queryFn: async () => {
      const client = createWebApiClient();
      const result = await client.listVendorSheetUploads();
      return result.data;
    },
  });

  if (isLoading) return null;
  if (!data?.length) return null;

  return (
    <section className="card-surface p-4 space-y-3">
      <div className="flex items-center gap-2">
        <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
        <h2 className="text-sm font-bold text-slate-900">WhatsApp inventory uploads</h2>
      </div>
      <ul className="space-y-2 max-h-64 overflow-y-auto">
        {data.map((upload) => (
          <li key={upload.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border border-slate-100 rounded-lg px-3 py-2">
            <div>
              <p className="font-semibold text-slate-900">{upload.filename}</p>
              <p className="text-muted">
                {STATUS_LABEL[upload.status] ?? upload.status}
                {upload.organizationName ? ` · ${upload.organizationName}` : ""}
                {upload.status === "applied" && upload.summary?.availableCount != null
                  ? ` · ${upload.summary.availableCount} available, ${upload.summary.unavailableCount ?? 0} unavailable`
                  : ""}
              </p>
            </div>
            <button
              type="button"
              className="text-primary font-semibold"
              onClick={() => {
                void createWebApiClient()
                  .downloadVendorSheetUpload(upload.id)
                  .then((blob) => {
                    const url = URL.createObjectURL(blob);
                    const anchor = document.createElement("a");
                    anchor.href = url;
                    anchor.download = upload.filename.endsWith(".csv") ? upload.filename : `${upload.filename}.csv`;
                    anchor.click();
                    URL.revokeObjectURL(url);
                  });
              }}
            >
              Download
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
