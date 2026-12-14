import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** An icon and a value. The words live in the tooltip and for screen readers. */
export function Fact({
  icon: Icon,
  label,
  children,
  className,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span title={label} className={cn("inline-flex items-center gap-1 whitespace-nowrap", className)}>
      <Icon className="h-3.5 w-3.5 shrink-0 text-primary/70" aria-hidden />
      <span className="sr-only">{label}: </span>
      {children}
    </span>
  );
}
