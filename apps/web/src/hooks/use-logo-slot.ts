import { useEffect, useState } from "react";
import { slotAt } from "@/lib/logo-slots";

/** The index of the logo to show now. It changes when the current slot's own seconds are up. */
export function useLogoSlot(seconds: readonly number[]): number {
  const [now, setNow] = useState(() => Date.now());
  const key = seconds.join(",");
  useEffect(() => {
    const { msLeft } = slotAt(Date.now(), seconds);
    if (!Number.isFinite(msLeft)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), msLeft + 20);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, now]);
  return slotAt(Date.now(), seconds).index;
}
