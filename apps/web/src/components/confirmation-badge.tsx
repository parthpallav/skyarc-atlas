import { CheckCircle2, Clock3, XCircle } from "lucide-react";
import { siteConfirmation } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

/** Site confirmation as an icon and one word. */
export function ConfirmationBadge({ status }: { status?: string | null }) {
  const { label, short, className } = siteConfirmation(status);
  const Icon = short === "Confirmed" ? CheckCircle2 : short === "Unavailable" ? XCircle : Clock3;
  return (
    <span
      title={label}
      className={cn("inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold", className)}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {short}
    </span>
  );
}
