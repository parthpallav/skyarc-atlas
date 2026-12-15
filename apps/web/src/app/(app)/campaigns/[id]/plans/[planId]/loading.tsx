import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

/** Shown the instant a plan is opened, in the same shape as the plan page. */
export default function PlanLoading() {
  return (
    <div aria-busy="true" aria-live="polite" className="-mx-3.5 -mt-3.5 sm:-mx-6 sm:-mt-6 lg:-mx-8 lg:-mt-8">
      <div className="night-board px-4 py-5 sm:px-6 lg:px-8">
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-white/80">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Opening plan…
        </p>
        <div className="mt-3 h-9 w-2/3 max-w-md animate-pulse rounded bg-white/15" />
        <div className="mt-4 h-12 w-48 animate-pulse rounded bg-white/15" />
      </div>
      <div className="grid gap-3 p-3.5 sm:p-6 md:grid-cols-[minmax(260px,32%)_minmax(0,1fr)] lg:p-8">
        <Skeleton className="h-72 rounded-xl" />
        <div className="space-y-3">
          <Skeleton className="h-52 rounded-xl" />
          <Skeleton className="h-52 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
