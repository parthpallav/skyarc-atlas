"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, CalendarDays, MapPin, PanelsTopLeft, Pencil, Search, Trash2, X, Clock3 } from "lucide-react";
import { ConfirmModal } from "@/components/confirm-modal";
import { completedPlanWarning } from "@/lib/plan-delete-warning";
import { OpenLink } from "@/components/open-link";
import { BudgetFigure } from "@/components/budget-figure";
import { SiteStrip, type PreviewSite } from "@/components/site-strip";
import { Fact } from "@/components/fact";
import { createWebApiClient } from "@/lib/api";
import { formatInr } from "@/lib/format";
import { formatDateIn } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { showJourneyGaps } from "@/lib/feature-flags";
import { CampaignCardSkeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/use-permissions";

type ListFilter = "ALL" | "PROPOSED" | "APPROVED" | "VENDOR_PENDING";

interface MediaPlanListRow {
  id: string;
  name: string;
  status: string;
  totalBudget: number | null;
  allocatedTotal?: number | null;
  previewSites?: PreviewSite[];
  createdAt: string;
  campaignId: string;
  canApprove?: boolean;
  isSiteRequest?: boolean;
  pendingVendorItemCount?: number;
  needsVendorAction?: boolean;
  campaign?: {
    name: string;
    startDate?: string | null;
    endDate?: string | null;
    lifecycleStatus?: string | null;
    advertiser?: { name: string };
  };
  _count?: { items: number };
}

function planStatusMeta(plan: MediaPlanListRow) {
  if (plan.status === "APPROVED") {
    return {
      label: "Approved",
      className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    };
  }
  if (plan.status === "PROPOSED") {
    return {
      label: "Proposed",
      className: "bg-violet-50 text-violet-800 border-violet-200",
    };
  }
  return {
    label: plan.status || "Draft",
    className: "bg-slate-100 text-slate-700 border-slate-200",
  };
}

function flightLabel(start?: string | null, end?: string | null) {
  if (!start && !end) return "Dates not set";
  const a = formatDateIn(start);
  const b = formatDateIn(end);
  if (a && b) return `${a} → ${b}`;
  return a || b || "Dates not set";
}

function isPlanningPlan(plan: MediaPlanListRow) {
  if (plan.isSiteRequest) return false;
  if (plan.status === "DRAFT") return false;
  if (plan.name.toLowerCase().includes("request")) return false;
  return true;
}

function hasVendorPending(plan: MediaPlanListRow) {
  if (!showJourneyGaps()) return false;
  return (
    Boolean(plan.needsVendorAction) ||
    (plan.status === "APPROVED" && (plan.pendingVendorItemCount ?? 0) > 0)
  );
}

function matchesFilter(plan: MediaPlanListRow, filter: ListFilter) {
  if (filter === "ALL") return true;
  if (filter === "PROPOSED") return plan.status === "PROPOSED";
  if (filter === "APPROVED") return plan.status === "APPROVED";
  if (filter === "VENDOR_PENDING") return hasVendorPending(plan);
  return true;
}

export default function MediaPlansPage() {
  const { isVendor, isClient } = usePermissions();
  const [searchTerm, setSearchTerm] = useState("");
  const [listFilter, setListFilter] = useState<ListFilter>("ALL");

  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<{ campaignId: string; id: string; name: string; lifecycleStatus?: string | null } | null>(null);
  const deleteMutation = useMutation({
    mutationFn: async (target: { campaignId: string; id: string }) => {
      const client = createWebApiClient();
      return client.deleteMediaPlan(target.campaignId, target.id);
    },
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["media-plans"] });
    },
  });
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["media-plans", searchTerm],
    queryFn: async () => {
      const client = createWebApiClient();
      const result = await client.listMediaPlans(1, 100, searchTerm.trim() || undefined);
      return (result.data as MediaPlanListRow[]).filter(isPlanningPlan);
    },
  });

  const rows = data ?? [];
  const plans = useMemo(
    () => rows.filter((p) => matchesFilter(p, listFilter)),
    [rows, listFilter]
  );

  const stats = useMemo(() => {
    const proposed = rows.filter((p) => p.status === "PROPOSED").length;
    const approved = rows.filter((p) => p.status === "APPROVED").length;
    const vendorPending = rows.filter(hasVendorPending).length;
    return { total: rows.length, proposed, approved, vendorPending };
  }, [rows]);

  const filters: { id: ListFilter; label: string; count?: number }[] = [
    { id: "ALL", label: "All", count: stats.total },
    { id: "PROPOSED", label: "Proposed", count: stats.proposed },
    { id: "APPROVED", label: "Approved", count: stats.approved },
    ...(showJourneyGaps() && !isVendor && !isClient
      ? [
          {
            id: "VENDOR_PENDING" as const,
            label: "Awaiting confirmation",
            count: stats.vendorPending,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4 pb-16 sm:pb-8">
      <PageHeader
        title="Media Plans"
        action={
          <div className="flex flex-wrap items-center gap-1.5">
            <Link href="/requests" className="btn-secondary gap-1.5 text-xs py-2 px-2.5">
              Requests
            </Link>
            <Link href="/campaigns" className="btn-secondary gap-1.5 text-xs py-2 px-2.5">
              <MapPin className="h-4 w-4 text-primary" />
              <span className="hidden sm:inline">From campaigns</span>
            </Link>
          </div>
        }
      />

      {!isVendor && !isClient ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: "Total", value: stats.total },
            { label: "Proposed", value: stats.proposed },
            { label: "Approved", value: stats.approved },
            { label: "Awaiting confirmation", value: stats.vendorPending },
          ].map((kpi) => (
            <div key={kpi.label} className="card-surface px-3 py-2.5">
              <p className="text-xs font-semibold text-muted">
                {kpi.label}
              </p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="card-surface space-y-3 p-3 sm:p-4">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search plans, campaigns, advertisers…"
            className="w-full rounded-lg border border-violet-200 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {searchTerm ? (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {filters.map((f) => {
            const on = listFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setListFilter(f.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  on
                    ? "border-primary bg-violet-50 text-primary"
                    : "border-slate-200 bg-white text-slate-600 hover:border-violet-200"
                }`}
              >
                {f.label}
                {typeof f.count === "number" ? (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-xs tabular-nums ${
                      on ? "bg-primary text-white" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {f.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <CampaignCardSkeleton key={i} />
          ))}
        </div>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Failed to load media plans.{" "}
          <button type="button" onClick={() => refetch()} className="font-medium underline">
            Retry
          </button>
        </p>
      ) : null}

      {!isLoading && !error && plans.length === 0 ? (
        <div className="card-surface px-6 py-12 text-center">
          <PanelsTopLeft className="mx-auto mb-3 h-10 w-10 text-primary opacity-80" />
          <p className="mb-1 font-medium text-slate-900">
            {searchTerm || listFilter !== "ALL" ? "No matching plans" : "No media plans yet"}
          </p>
          <p className="mx-auto mb-5 max-w-md text-sm text-muted">
            {searchTerm || listFilter !== "ALL"
              ? "Try another search or clear filters."
              : "Generate a plan from a campaign. Site holds from Locations go to Requests."}
          </p>
          {searchTerm || listFilter !== "ALL" ? (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setSearchTerm("");
                setListFilter("ALL");
              }}
            >
              Clear filters
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link href="/requests" className="btn-secondary">
                Open requests
              </Link>
              <Link href="/campaigns" className="btn-primary">
                Open campaigns
              </Link>
            </div>
          )}
        </div>
      ) : null}

      {!isLoading && !error && plans.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {plans.map((plan) => {
            const status = planStatusMeta(plan);
            const siteCount = plan._count?.items ?? 0;
            const href = `/campaigns/${plan.campaignId}/plans/${plan.id}`;

            return (
              <article
                key={plan.id}
                className="card-surface group flex flex-col overflow-hidden transition-all hover:border-primary/35 hover:shadow-md"
              >
                <OpenLink
                  href={href}
                  className="flex flex-1 flex-col"
                  onWarm={() =>
                    void queryClient.prefetchQuery({
                      queryKey: ["media-plan", plan.campaignId, plan.id],
                      queryFn: async () =>
                        (await createWebApiClient().getMediaPlan(plan.campaignId, plan.id)).data,
                      staleTime: 30_000,
                    })
                  }
                >
                  <SiteStrip sites={plan.previewSites ?? []} total={siteCount} />
                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${status.className}`}
                      >
                        {status.label}
                      </span>
                      <h2 className="mt-2 truncate font-display text-2xl font-bold text-slate-900 group-hover:text-primary">
                        {plan.name}
                      </h2>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        <span className="font-medium text-slate-700">
                          {plan.campaign?.advertiser?.name ?? "Advertiser"}
                        </span>
                        {plan.campaign?.name ? ` · ${plan.campaign.name}` : null}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-violet-300 transition-colors group-hover:text-primary" />
                  </div>

                  {plan.allocatedTotal != null ? (
                    <div className="mt-4">
                      <BudgetFigure spent={plan.allocatedTotal} budget={plan.totalBudget} />
                    </div>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-800">
                    <Fact icon={MapPin} label="Sites">{siteCount}</Fact>
                    <Fact icon={CalendarDays} label="Campaign dates">
                      {flightLabel(plan.campaign?.startDate, plan.campaign?.endDate)}
                    </Fact>
                    {(plan.pendingVendorItemCount ?? 0) > 0 ? (
                      <Fact icon={Clock3} label="Sites awaiting confirmation" className="text-amber-700">
                        {plan.pendingVendorItemCount}
                      </Fact>
                    ) : null}
                  </div>
                  </div>
                </OpenLink>

                {!isVendor && !isClient ? (
                  <div className="flex items-center justify-end gap-1 border-t border-violet-50 px-3 py-2">
                    <Link
                      href={href}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-violet-50"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                      Change sites
                    </Link>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                      disabled={deleteMutation.isPending}
                      onClick={() => setDeleteTarget({ campaignId: plan.campaignId, id: plan.id, name: plan.name, lifecycleStatus: plan.campaign?.lifecycleStatus })}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      Delete
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete media plan"
        description={deleteTarget ? `Delete "${deleteTarget.name}"? This cannot be undone.${completedPlanWarning(deleteTarget.lifecycleStatus)}` : undefined}
        confirmLabel="Delete plan"
        danger
        busy={deleteMutation.isPending}
        error={deleteMutation.error?.message}
        onClose={() => {
          if (deleteMutation.isPending) return;
          deleteMutation.reset();
          setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget);
        }}
      />
    </div>
  );
}
