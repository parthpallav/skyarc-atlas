"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

type Phase = "idle" | "loading" | "done";

/** True for a plain click on a link that goes to another page of this site. */
function opensAnotherPage(event: MouseEvent): boolean {
  if (event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const link = (event.target as Element | null)?.closest("a");
  if (!link || link.target === "_blank" || link.hasAttribute("download")) return false;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  return url.pathname !== window.location.pathname;
}

/**
 * A thin bar across the top that starts the moment a link is clicked and
 * finishes when the new page arrives, so a slow page never looks stuck.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<Phase>("idle");
  const giveUp = useRef<number | undefined>(undefined);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!opensAnotherPage(event)) return;
      setPhase("loading");
      window.clearTimeout(giveUp.current);
      giveUp.current = window.setTimeout(() => setPhase("idle"), 30_000);
    };
    // Capture phase: Next's own link handler marks the click as handled first.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    window.clearTimeout(giveUp.current);
    setPhase((current) => (current === "loading" ? "done" : current));
    const reset = window.setTimeout(() => setPhase("idle"), 400);
    return () => window.clearTimeout(reset);
  }, [pathname]);

  if (phase === "idle") return null;

  return (
    <div
      role="progressbar"
      aria-label="Opening page"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-1"
    >
      <div
        className="h-full bg-[var(--skyarc-lamp)] shadow-[0_0_8px_var(--skyarc-lamp)]"
        style={
          phase === "done"
            ? { width: "100%", opacity: 0, transition: "width 0.2s ease-out, opacity 0.3s ease 0.15s" }
            : { width: "85%", transition: "width 12s cubic-bezier(0.1, 0.6, 0.2, 1)" }
        }
      />
    </div>
  );
}
