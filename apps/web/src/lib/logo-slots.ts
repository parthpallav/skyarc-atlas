/** Logic for the slots of an LED site: one logo per slot, each with its own seconds. */
import { MAP_LOGO_DEFAULT_SECONDS, MAP_LOGO_MAX_SECONDS, MAP_LOGO_MAX_SLOTS } from "@skyarc/shared";

export const DEFAULT_SLOT_SECONDS = MAP_LOGO_DEFAULT_SECONDS;

/** One slot of the loop. An empty logo is a slot that has nothing to show yet. */
export interface SlotCell {
  logo: string;
  seconds: number;
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** Number of slots to show: what the team saved, else what the inventory has. Never fewer than the logos saved. */
export function slotCountFor(saved: number | null | undefined, logos: readonly string[], hint: number | null | undefined): number {
  const wanted = saved ?? hint ?? 1;
  return clamp(Math.max(wanted, logos.length, 1), 1, MAP_LOGO_MAX_SLOTS);
}

export function slotCells(logos: readonly string[], seconds: readonly number[], count: number): SlotCell[] {
  return Array.from({ length: count }, (_, i) => ({ logo: logos[i] ?? "", seconds: seconds[i] ?? DEFAULT_SLOT_SECONDS }));
}

const replaceAt = (cells: readonly SlotCell[], index: number, change: Partial<SlotCell>): SlotCell[] =>
  cells.map((cell, i) => (i === index ? { ...cell, ...change } : cell));

export const setSlotLogo = (cells: readonly SlotCell[], index: number, logo: string) => replaceAt(cells, index, { logo });
export const clearSlot = (cells: readonly SlotCell[], index: number) => replaceAt(cells, index, { logo: "" });

/** Whole seconds from 1 to 300. Anything else that is not a number goes back to the default. */
export function setSlotSeconds(cells: readonly SlotCell[], index: number, seconds: number): SlotCell[] {
  const value = Number.isFinite(seconds) ? clamp(Math.round(seconds), 1, MAP_LOGO_MAX_SECONDS) : DEFAULT_SLOT_SECONDS;
  return replaceAt(cells, index, { seconds: value });
}

const lastFilled = (cells: readonly SlotCell[]) => cells.reduce((last, cell, i) => (cell.logo ? i : last), -1);

/** Grows or shrinks the loop. It never removes a slot that has a logo. */
export function resizeSlots(cells: readonly SlotCell[], count: number): SlotCell[] {
  const size = clamp(Math.max(count, lastFilled(cells) + 1), 1, MAP_LOGO_MAX_SLOTS);
  if (size <= cells.length) return cells.slice(0, size);
  return [...cells, ...Array.from({ length: size - cells.length }, () => ({ logo: "", seconds: DEFAULT_SLOT_SECONDS }))];
}

/** What to save: slots up to the last one with a logo, so each logo keeps its own slot. */
export function toSavePayload(cells: readonly SlotCell[]): { logos: string[]; seconds: number[] } {
  const used = cells.slice(0, lastFilled(cells) + 1);
  return { logos: used.map((c) => c.logo), seconds: used.map((c) => c.seconds) };
}

/** What the map plays: only slots with a logo, each for its own time. */
export function playbackOf(logos: readonly string[], seconds: readonly number[]): { logos: string[]; seconds: number[] } {
  const played = logos.map((logo, i) => ({ logo, seconds: seconds[i] ?? DEFAULT_SLOT_SECONDS })).filter((slot) => slot.logo);
  return { logos: played.map((s) => s.logo), seconds: played.map((s) => s.seconds) };
}

export const loopSeconds = (seconds: readonly number[]) => seconds.reduce((sum, s) => sum + s, 0);

/** Which logo is up at this moment, and how long until the next one. Counted from the clock, so every board changes together. */
export function slotAt(nowMs: number, seconds: readonly number[]): { index: number; msLeft: number } {
  if (seconds.length < 2) return { index: 0, msLeft: Infinity };
  const loopMs = loopSeconds(seconds) * 1000;
  const into = nowMs % loopMs;
  let start = 0;
  for (let index = 0; index < seconds.length; index += 1) {
    const end = start + seconds[index] * 1000;
    if (into < end) return { index, msLeft: end - into };
    start = end;
  }
  return { index: 0, msLeft: seconds[0] * 1000 };
}
