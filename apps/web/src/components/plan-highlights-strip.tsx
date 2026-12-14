import { CheckCircle2, Clock3, MapPin, Route, Wallet, type LucideIcon } from "lucide-react";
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

  return (
    <div
      aria-label="Plan summary"
      className="flex shrink-0 flex-wrap items-end gap-x-5 gap-y-2 sm:gap-x-6"
    >
      <Stat icon={MapPin} label="Sites" value={highlights.siteCount} />
      {highlights.corridors > 0 ? (
        <Stat icon={Route} label="Roads covered" value={highlights.corridors} />
      ) : null}
      {showMoney && highlights.overBy > 1 ? (
        <Stat icon={Wallet} label="Over budget" value={formatInr(highlights.overBy)} tone="text-rose-300" />
      ) : showMoney && highlights.unused > 0 ? (
        <Stat icon={Wallet} label="Unused budget" value={formatInr(highlights.unused)} />
      ) : null}
      {isCurrentPlan ? (
        waiting > 0 ? (
          <Stat icon={Clock3} label="Waiting" value={waiting} tone="text-[var(--skyarc-lamp)]" />
        ) : (
          <Stat icon={CheckCircle2} label="Confirmed" value="All" tone="text-emerald-300" />
        )
      ) : null}
    </div>
  );
}

/** A headline figure with its icon and a one- or two-word name. */
function Stat({
  icon: Icon,
  label,
  value,
  tone = "text-white",
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  tone?: string;
}) {
  return (
    <div>
      <p className={`flex items-center gap-1.5 font-display text-2xl font-bold leading-none tabular-nums sm:text-3xl ${tone}`}>
        <Icon className="h-5 w-5 opacity-70" aria-hidden />
        {value}
      </p>
      <p className="mt-1 text-xs text-white/60">{label}</p>
    </div>
  );
}
