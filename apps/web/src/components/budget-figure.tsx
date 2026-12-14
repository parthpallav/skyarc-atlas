import { formatInr } from "@/lib/format";

/** The money a plan spends, large, with how much of the budget that is. */
export function BudgetFigure({ spent, budget }: { spent: number; budget?: number | null }) {
  const share = budget && budget > 0 ? Math.min(100, Math.floor((spent / budget) * 100)) : null;

  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-3xl font-bold leading-none tabular-nums text-slate-900">
          {formatInr(spent)}
        </span>
        {share != null ? (
          <span className="text-xs text-muted">of {formatInr(budget!)}</span>
        ) : null}
      </div>
      {share != null ? (
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-violet-100"
          title={`${share}% of budget planned`}
        >
          <div className="bar-fill h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
        </div>
      ) : null}
    </div>
  );
}
