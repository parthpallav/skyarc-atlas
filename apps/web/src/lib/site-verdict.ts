/** Short, plain summaries of a site's scores, shown before any detail. */
const EXCELLENT = 80;
const GOOD = 65;

export function scoreWord(score: number | null | undefined): string {
  if (score == null) return "Not rated";
  if (score >= EXCELLENT) return "Excellent";
  return score >= GOOD ? "Good" : "Fair";
}

export function siteStrengths(
  metrics: ReadonlyArray<{ label: string; score: number }>
): string | null {
  const strong = [...metrics]
    .filter((metric) => metric.score >= GOOD)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((metric) => metric.label.toLowerCase());
  return strong.length > 0 ? `Best for ${strong.join(" and ")}` : null;
}
