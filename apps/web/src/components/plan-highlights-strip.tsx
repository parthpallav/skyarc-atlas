import { CheckCircle2, Clock3, MapPin, Route, Wallet } from "lucide-react";
import { Fact } from "@/components/fact";
import { FORMAT_WORDS, formatIcon } from "@/components/site-icons";
import { formatInr } from "@/lib/format";
import { planHighlights } from "@/lib/plan-highlights";

/** The plan at a glance: sites, mix, money left and what still needs doing. */
export function PlanHighlightsStrip({
  highlights,
  showMoney,
  isCurrentPlan,
}: {
  highlights: ReturnType<typeof planHighlights>;
  showMoney: boolean;
  isCurrentPlan: boolean;
}) {
  const waiting = highlights.awaitingApproval;
  const over = highlights.overBy > 1;

  return (
    <div
      aria-label="Plan summary"
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-primary/15 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
    >
      <Fact icon={MapPin} label="Sites">{highlights.siteCount}</Fact>
      {highlights.corridors > 0 ? (
        <Fact icon={Route} label="Roads covered">{highlights.corridors}</Fact>
      ) : null}
      {highlights.formatCounts.map((row) => (
        <Fact key={row.bucket} icon={formatIcon(row.bucket)} label={FORMAT_WORDS[row.bucket]!}>
          {row.count}
        </Fact>
      ))}
      {showMoney && (over || highlights.unused > 0) ? (
        <Fact
          icon={Wallet}
          label={over ? "Over budget" : "Unused budget"}
          className={over ? "text-rose-700" : "text-muted"}
        >
          {formatInr(over ? highlights.overBy : highlights.unused)} {over ? "over" : "left"}
        </Fact>
      ) : null}
      {isCurrentPlan ? (
        waiting > 0 ? (
          <Fact icon={Clock3} label="Sites awaiting confirmation" className="text-amber-700">
            {waiting} waiting
          </Fact>
        ) : (
          <Fact icon={CheckCircle2} label="All sites confirmed" className="text-emerald-700">
            Confirmed
          </Fact>
        )
      ) : null}
    </div>
  );
}
