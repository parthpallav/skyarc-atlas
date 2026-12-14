/** Wording for the customer PDF. Kept apart from drawing so it can be tested. */

type BriefLike = {
  objective?: unknown;
  objectives?: unknown;
  cities?: unknown;
  geographicFocus?: unknown;
} | null | undefined;

function textList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

export function briefObjective(brief: BriefLike): string {
  if (typeof brief?.objective === "string" && brief.objective.trim()) return brief.objective.trim();
  return textList(brief?.objectives).join("; ") || "—";
}

export function briefGeography(brief: BriefLike): string {
  const focus = textList(brief?.geographicFocus);
  return (focus.length ? focus : textList(brief?.cities)).join(", ") || "—";
}

export function cityLabel(siteCities: Array<string | null | undefined>, brief: BriefLike): string {
  const fromSites = [...new Set(textList(siteCities))];
  return (fromSites.length ? fromSites : textList(brief?.cities)).join(", ") || "—";
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function planHeadline(input: {
  sites: number;
  corridors: number;
  averageIndex: number | null;
}): string {
  const parts = [plural(input.sites, "site")];
  if (input.corridors > 0) parts[0] += ` across ${plural(input.corridors, "corridor")}`;
  if (input.averageIndex != null) parts.push(`average Skyarc Index ${input.averageIndex} of 100`);
  return parts.join(" · ");
}

export function siteRowLabel(code: string, name: string, road: string | null): string {
  const lower = name.toLowerCase();
  const prefix = code && code !== "—" && !lower.includes(code.toLowerCase()) ? `${code} · ` : "";
  const suffix = road && !lower.includes(road.toLowerCase()) ? ` — ${road}` : "";
  return `${prefix}${name}${suffix}`;
}

export function holdNote(input: {
  totalSites: number;
  confirmed: number;
  heldUntil: Date | null;
}): string {
  if (input.totalSites > 0 && input.confirmed >= input.totalSites) {
    return "All sites are confirmed for the flight dates shown.";
  }
  if (input.heldUntil) {
    const until = input.heldUntil.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
    return `Sites awaiting media-owner confirmation are held until ${until}.`;
  }
  return "Sites are not held yet. Availability is confirmed when the plan is selected.";
}
