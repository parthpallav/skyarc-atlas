"use client";

import { CheckCircle2, Clock3, MapPin, XCircle } from "lucide-react";
import { Fact } from "@/components/fact";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createWebApiClient } from "@/lib/api";
import { formatDeadline } from "@/lib/dates";
import { cn } from "@/lib/utils";

type CommitmentSummary = {
  lifecycleStatus?: string;
  currentPlan?: { id: string; name: string; status: string; itemCount: number } | null;
  commitments?: Array<{
    bookingId: string;
    status: string;
    executionStatus: string;
    holdExpiresAt?: string | null;
    items: Array<{ id: string; status: string; slotsConsumed: number }>;
  }>;
  activation?: {
    ready: boolean;
    blockers: Array<{ code: string; message: string }>;
    checks: {
      confirmedItemCount: number;
      pendingVendorItemCount: number;
      rejectedItemCount: number;
    };
    partialLaunch?: boolean;
  };
  customerAcceptance?: { present: boolean; note: string };
  disclaimer?: string;
};

/** Turns a stored status code into plain words. */
function statusLabel(code: string): string {
  const words = code.toLowerCase().replace("vendor", "owner").replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function CampaignCommitmentPanel({
  campaignId,
  canEdit,
  startDate,
  audience = "internal",
}: {
  campaignId: string;
  canEdit: boolean;
  startDate?: string | null;
  /** Clients get a read-only hold/commitment view without Mark live. */
  audience?: "internal" | "client";
}) {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["campaign-commitment", campaignId],
    queryFn: async () => {
      const client = createWebApiClient();
      const result = await client.getCampaignCommitment(campaignId);
      return result.data as CommitmentSummary;
    },
  });

  const markLive = useMutation({
    mutationFn: async () => {
      const client = createWebApiClient();
      return client.markCampaignLive(campaignId, "planner_mark_live");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] });
      await queryClient.invalidateQueries({ queryKey: ["campaign-commitment", campaignId] });
    },
  });

  if (isLoading) {
    return (
      <section className="rounded-xl border border-primary/15 bg-white p-4 text-sm text-muted">
        Loading commitment summary…
      </section>
    );
  }

  if (error || !data) {
    return null;
  }

  const scheduled =
    data.lifecycleStatus === "ACTIVE" &&
    startDate &&
    new Date(startDate).getTime() > Date.now();
  const liveLabel =
    data.lifecycleStatus === "ACTIVE"
      ? scheduled
        ? "Scheduled (marked live)"
        : "Live campaign"
      : data.lifecycleStatus === "PENDING_APPROVAL"
        ? "Awaiting confirmation"
        : data.lifecycleStatus ?? "Draft";

  const forClient = audience === "client";

  return (
    <section className="rounded-xl border border-primary/15 bg-white">
      <div className="border-b border-primary/10 px-4 py-3">
        <h2 className="text-base font-bold text-slate-900">
          Reservations
        </h2>
      </div>
      <div className="space-y-3 p-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
              data.lifecycleStatus === "ACTIVE"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-amber-200 bg-amber-50 text-amber-900"
            )}
          >
            {liveLabel}
          </span>
        </div>

        {(data.commitments ?? []).length === 0 ? (
          <p className="text-muted">No sites reserved yet.</p>
        ) : (
          <ul className="space-y-2">
            {(data.commitments ?? []).map((c) => (
              <li
                key={c.bookingId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/80 px-3 py-2"
              >
                <Fact icon={MapPin} label="Sites">{c.items.length}</Fact>
                <span className="font-medium text-slate-900">{statusLabel(c.status)}</span>
                {c.holdExpiresAt ? (
                  <Fact icon={Clock3} label="Reserved until" className="text-xs text-muted">
                    {formatDeadline(c.holdExpiresAt)}
                  </Fact>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {data.activation ? (
          <div className="rounded-lg border border-primary/10 bg-primary/[0.03] px-3 py-2">
            <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
              <Fact icon={CheckCircle2} label="Confirmed sites" className="text-emerald-700">
                {data.activation.checks.confirmedItemCount} confirmed
              </Fact>
              <Fact icon={Clock3} label="Sites awaiting confirmation" className="text-amber-700">
                {data.activation.checks.pendingVendorItemCount} waiting
              </Fact>
              {data.activation.checks.rejectedItemCount > 0 ? (
                <Fact icon={XCircle} label="Unavailable sites" className="text-rose-700">
                  {data.activation.checks.rejectedItemCount} unavailable
                </Fact>
              ) : null}
            </div>
            {!forClient && canEdit && data.lifecycleStatus !== "ACTIVE" ? (
              <div className="mt-3 space-y-1.5">
                <button
                  type="button"
                  className="btn-primary px-3 py-1.5 text-xs"
                  disabled={!data.activation.ready || markLive.isPending}
                  onClick={() => markLive.mutate()}
                  title={
                    data.activation.ready
                      ? "Mark campaign live with audit trail"
                      : "Resolve readiness blockers first"
                  }
                >
                  {markLive.isPending ? "…" : "Mark live"}
                </button>
              </div>
            ) : null}
            {markLive.isError ? (
              <p className="mt-2 text-xs text-red-700">
                {markLive.error instanceof Error
                  ? markLive.error.message
                  : "Could not mark live"}
              </p>
            ) : null}
          </div>
        ) : null}

        {!forClient && data.customerAcceptance ? (
          <p className="text-xs text-muted">{data.customerAcceptance.note}</p>
        ) : null}
      </div>
    </section>
  );
}
