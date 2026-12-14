/**
 * Customer-facing wording for site confirmation. Screens use these so that
 * database codes and team jargon never reach a brand.
 */
export interface StatusLabel {
  label: string;
  short: "Confirmed" | "Unavailable" | "Waiting";
  className: string;
}

const AWAITING = "Awaiting confirmation";

export function siteConfirmation(status?: string | null): StatusLabel {
  switch ((status ?? "PENDING").toUpperCase()) {
    case "APPROVED":
      return { label: "Confirmed", short: "Confirmed", className: "border-emerald-200 bg-emerald-50 text-emerald-800" };
    case "REJECTED":
      return { label: "Not available", short: "Unavailable", className: "border-rose-200 bg-rose-50 text-rose-800" };
    default:
      return { label: AWAITING, short: "Waiting", className: "border-amber-200 bg-amber-50 text-amber-900" };
  }
}

export function awaitingText(count: number): string {
  return count > 0 ? `${count} awaiting confirmation` : AWAITING;
}
