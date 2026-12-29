/** Extra sentence for the delete dialog. */
export const completedPlanWarning = (lifecycleStatus?: string | null): string =>
  lifecycleStatus === "COMPLETED" ? " This campaign is completed, so this removes part of its record of what ran." : "";
