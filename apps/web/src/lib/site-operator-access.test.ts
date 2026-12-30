import { describe, expect, it } from "vitest";
import { canAccessRoute, roleLabel } from "./permissions";
import { getNavLinks } from "./navigation";
import { resolveLocationUiGates } from "./location-ui-gates";

const user = { id: "u", email: "o@x.test", name: "Ops", role: "SITE_OPERATOR", organizationId: null } as never;

describe("site operator screens", () => {
  it("opens locations and the city, and nothing about planning or admin", () => {
    for (const path of ["/locations", "/locations/1", "/locations/1/edit", "/city-3d", "/city-3d/classic", "/admin/city-3d", "/account"]) {
      expect(canAccessRoute(user, path), path).toBe(true);
    }
    for (const path of ["/dashboard", "/locations/new", "/campaigns", "/media-plans", "/requests", "/admin/settings", "/admin/organizations", "/organization"]) {
      expect(canAccessRoute(user, path), path).toBe(false);
    }
    expect(getNavLinks(user).map((l) => l.href)).toEqual(["/locations", "/city-3d"]);
    expect(roleLabel("SITE_OPERATOR")).toBe("Site Operator");
  });

  it("edits only photos and site details", () => {
    const gates = resolveLocationUiGates({
      isSiteOperator: true, isClient: false, isVendor: false, isInternal: false, isAdmin: false, isReadOnly: false,
      isOwned: true, canEdit: true, showVendorDetails: true, canViewClientPricing: false, orbitUiEnabled: true, adtechBookingEnabled: true,
    });
    expect(gates.editTabs.map((t) => t.id)).toEqual(["photos", "site"]);
    expect(gates.detailTabs.map((t) => t.id)).toEqual(["overview"]);
    expect([gates.showVendorCommercial, gates.showSkyarcPricing, gates.showFacesTab, gates.showRatesTab]).toEqual([false, false, false, false]);
  });
});
