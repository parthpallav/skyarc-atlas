import {
  isReadOnly,
  canViewClientPricing,
  isClientUser,
  isInternalUser,
  canManageMapContent,
  isSiteOperator,
  isAdminRole,
  isSuperAdmin,
  canWriteCampaigns,
  canMutateCampaign,
} from "@skyarc/shared";
import { useAuth } from "@/hooks/use-auth";
import {
  canAccessRoute,
  canEditLocation,
  getLandingPath,
  isLegacyViewOnlyRole,
  isVendorPortalUser,
  roleLabel,
  toAuthUser,
} from "@/lib/permissions";

export function usePermissions() {
  const { user } = useAuth();
  const authUser = user ? toAuthUser(user) : null;

  return {
    user,
    authUser,
    isAuthenticated: Boolean(user),
    isReadOnly: authUser ? isReadOnly(authUser) : true,
    isLegacyViewOnly: user ? isLegacyViewOnlyRole(user.role) : false,
    isVendor: user ? isVendorPortalUser(user) : false,
    isClient: authUser ? isClientUser(authUser) : false,
    isInternal: authUser ? isInternalUser(authUser) : false,
    isSiteOperator: authUser ? isSiteOperator(authUser) : false,
    canManageMap: authUser ? canManageMapContent(authUser) : false,
    isAdmin: authUser ? isAdminRole(authUser) : false,
    isSuperAdmin: authUser ? isSuperAdmin(authUser) : false,
    canWriteCampaigns: authUser ? canWriteCampaigns(authUser) : false,
    canMutateCampaign: (campaign: { createdByUserId?: string | null }) =>
      authUser ? canMutateCampaign(authUser, campaign) : false,
    canViewClientPricing: authUser ? canViewClientPricing(authUser) : false,
    roleLabel: user ? roleLabel(user.role) : "",
    canAccessRoute: (pathname: string) => canAccessRoute(user, pathname),
    landingPath: user ? getLandingPath(user) : "/login",
    canEditLocation: (
      location: Parameters<typeof canEditLocation>[1]
    ) => canEditLocation(user, location),
  };
}
