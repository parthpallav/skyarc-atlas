import { MIX_COLORS } from "@/components/dashboard-viz";
import { FORMAT_WORDS, formatIcon } from "@/components/site-icons";
import { formatInr } from "@/lib/format";
import { spendByFormat } from "@/lib/plan-highlights";

/**
 * Where the budget goes: one bar, one colour per format. The unfilled part is
 * money still unused.
 */
export function SpendBar({
  items,
  budget,
}: {
  items: Parameters<typeof spendByFormat>[0];
  budget: number;
}) {
  const parts = spendByFormat(items);
  const spent = parts.reduce((sum, part) => sum + part.amount, 0);
  const scale = Math.max(budget, spent);
  if (scale <= 0) return null;

  return (
    <div>
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-white/15">
        {parts.map((part) => (
          <div
            className="bar-fill"
            key={part.bucket}
            title={`${FORMAT_WORDS[part.bucket]}: ${formatInr(part.amount)}`}
            style={{ width: `${(part.amount / scale) * 100}%`, background: MIX_COLORS[part.bucket] }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/80">
        {parts.map((part) => {
          const Icon = formatIcon(part.bucket);
          return (
            <span
              key={part.bucket}
              title={FORMAT_WORDS[part.bucket]}
              className="inline-flex items-center gap-1 tabular-nums"
            >
              <Icon className="h-3.5 w-3.5" style={{ color: MIX_COLORS[part.bucket] }} aria-hidden />
              <span className="sr-only">{FORMAT_WORDS[part.bucket]}: </span>
              {formatInr(part.amount)}
            </span>
          );
        })}
      </div>
    </div>
  );
}
