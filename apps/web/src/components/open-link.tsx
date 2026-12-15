"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface OpenLinkProps {
  href: string;
  className?: string;
  children: React.ReactNode;
  /** Start loading the page's data when the pointer arrives or a finger touches. */
  onWarm?: () => void;
}

/**
 * A card-sized link that answers a click straight away: the card dims and says
 * it is opening, and the page's data starts loading before the click lands.
 */
export function OpenLink({ href, className, children, onWarm }: OpenLinkProps) {
  const [opening, setOpening] = useState(false);
  const warmed = useRef(false);

  useEffect(() => {
    if (!opening) return;
    // If the page never arrives, hand the card back.
    const timer = window.setTimeout(() => setOpening(false), 30_000);
    return () => window.clearTimeout(timer);
  }, [opening]);

  const warm = () => {
    if (warmed.current) return;
    warmed.current = true;
    onWarm?.();
  };

  return (
    <Link
      href={href}
      onClick={(event) => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey) setOpening(true);
      }}
      onMouseEnter={warm}
      onFocus={warm}
      onTouchStart={warm}
      aria-busy={opening}
      className={cn("relative", className, opening && "pointer-events-none")}
    >
      <div className={cn("flex flex-1 flex-col transition-opacity", opening && "opacity-50")}>
        {children}
      </div>
      {opening ? (
        <span className="absolute inset-0 flex items-center justify-center" role="status">
          <span className="inline-flex items-center gap-2 rounded-full bg-[var(--skyarc-night)] px-4 py-2 text-sm font-semibold text-white shadow-lg">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Opening…
          </span>
        </span>
      ) : null}
    </Link>
  );
}
