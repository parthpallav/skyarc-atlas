"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { SlotCell } from "@/lib/logo-slots";

interface SlotCellViewProps {
  cell: SlotCell;
  number: number;
  /** Shows the seconds box. A site that is not digital has one logo and no timing. */
  timed: boolean;
  busy: boolean;
  compact: boolean;
  onFile: (file: File) => void;
  onRemove: () => void;
  onSeconds: (seconds: number) => void;
}

/** One slot of an LED loop: its logo to upload or change, and how many seconds it stays up. */
export function SlotCellView({ cell, number, timed, busy, compact, onFile, onRemove, onSeconds }: SlotCellViewProps) {
  const [draft, setDraft] = useState(String(cell.seconds));
  useEffect(() => setDraft(String(cell.seconds)), [cell.seconds]);
  const commit = () => {
    const value = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(value)) setDraft(String(cell.seconds));
    else onSeconds(value);
  };
  return (
    <li className="flex flex-col items-center gap-1">
      {timed ? <span className="text-xs font-semibold text-slate-700">Slot {number}</span> : null}
      <label
        className={cn(
          "grid cursor-pointer place-items-center rounded-lg border-4 border-slate-800 bg-white p-1.5 text-center focus-within:ring-2 focus-within:ring-primary",
          compact ? "h-16 w-24" : "h-24 w-44",
        )}
      >
        {cell.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cell.logo} alt={`Brand logo for slot ${number}. Choose a file to change it`} className="max-h-full min-h-0 max-w-full object-contain" />
        ) : (
          <span className="text-xs font-semibold text-slate-600">{busy ? "Please wait…" : "+ Upload"}</span>
        )}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label={cell.logo ? `Change logo for slot ${number}` : `Upload logo for slot ${number}`}
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onFile(file);
          }}
        />
      </label>
      {timed ? (
        <label className="flex items-center gap-1 text-xs text-slate-600">
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={300}
            value={draft}
            disabled={busy}
            aria-label={`Seconds for slot ${number}`}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
            className="w-14 rounded-md border border-border bg-card px-1.5 py-0.5 text-center text-xs text-slate-900"
          />
          sec
        </label>
      ) : null}
      {cell.logo ? (
        <button type="button" disabled={busy} onClick={onRemove} className="text-xs font-semibold text-rose-700 hover:underline">
          Remove
        </button>
      ) : null}
    </li>
  );
}
