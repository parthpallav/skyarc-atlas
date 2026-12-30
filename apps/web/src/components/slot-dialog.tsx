"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";

/** A window over the page for one slot: the side panel is too short to edit in. */
export function SlotDialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Close dialog" className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} className="relative z-10 max-h-full w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-4 shadow-xl">
        <h2 className="mb-2 text-sm font-bold text-slate-900">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
