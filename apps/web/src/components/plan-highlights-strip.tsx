import { formatInr } from "@/lib/format";
import { planHighlights } from "@/lib/plan-highlights";

/** One-line reading of the plan: mix, money left and what still needs doing. */
export function PlanHighlightsStrip({
  highlights,
  showMoney,
  isCurrentPlan,
}: {
  highlights: ReturnType<typeof planHighlights>;
  showMoney: boolean;
  isCurrentPlan: boolean;
}) {
  const notes: string[] = [];
  if (showMoney && highlights.overBy > 1) {
    notes.push(`Over budget by ${formatInr(highlights.overBy)}`);
  } else if (showMoney && highlights.unused > 0) {
    notes.push(
      highlights.roomForMore > 0
        ? `${formatInr(highlights.unused)} unused, room for ${highlights.roomForMore} more ${highlights.roomForMore === 1 ? "site" : "sites"}`
        : `${formatInr(highlights.unused)} unused`
    );
  }
  if (isCurrentPlan) {
    notes.push(
      highlights.awaitingApproval > 0
        ? `${highlights.awaitingApproval} awaiting media-owner approval`
        : "All sites confirmed"
    );
  }

  return (
    <div
      aria-label="Plan summary"
      className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-primary/15 bg-white px-3 py-2 text-xs"
    >
      <span className="font-semibold text-slate-900">{highlights.summary}</span>
      {notes.map((note) => (
        <span key={note} className="text-muted">
          {note}
        </span>
      ))}
    </div>
  );
}
