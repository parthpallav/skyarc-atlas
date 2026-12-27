# City 3D: hoarding markers with each site's brand logo

Status: waiting for approval (2026-12-26)

## Why
The team wants to see, on the 3D map, which brand is running at which site.

## What it does
- On **Rajkot in 3D**, each of our sites is drawn as a 3D hoarding instead of the cone and ball:
  dark frame, three lamps on top, two legs on the site's point, white face.
- The face shows that site's brand logo. With no logo, it shows the Skyarc logo.
- The board turns with the site's facing direction (`orientationDeg`) when it is set, and can be
  read from both sides. Without a direction it faces south.
- Plan sites keep their number and get an amber frame. The selected site gets a pink frame.
- The board grows a little when zoomed out, so the logo stays readable.
- The logo is added, changed or removed on the site's edit page.

## Who sees logos
Only the internal team (Super admin, Admin, Media planner). Clients and vendors see the Skyarc board.
The server does not send them any logo. A "Brand logos" switch on the map hides logos for screen sharing.

## Not included
- The simple 2D map.
- Full-size creative artwork, video, or a history of past brands.
- Automatic removal when a campaign ends. The logo stays until someone changes it.
- The admin "places" markers, which stay as they are.

## Approaches
| Approach | Trade-off | Result |
|---|---|---|
| A. Small logo saved in the database | Simple and reliable; soft up close for detailed artwork | **Picked** |
| B. Full image in file storage | Sharp; needs storage access setup for the 3D map and more code | Not now |

## How (builder's calls)
- New table `LocationMapLogo` (site id, image as a data URL, updated at), SQL migration `0013`.
  A separate table keeps logos out of the normal site list and its caches.
- Resize in the browser with the existing helper in `lib/city3d-logo.ts`, longest side 256 px,
  same size limit and file types (PNG, JPEG, WebP).
- API: one request returns all visible logos; one saves a site's logo; one removes it.
  Saving needs an internal role and write access to the site.
- A new marker component replaces the `Pin` used by `SiteMarkers.jsx`. The landmark pins in
  `Sights.jsx` are unchanged. A logo keeps its shape inside the face and is never stretched.
- A logo that fails to load falls back to the Skyarc board.

## Done when
- Upload a logo on a site and it appears on that site's hoarding after a reload.
- A client login gets no logos from the API.
- Sites without a logo show the Skyarc board; plan numbers and selection still work.
- Existing tests pass, with new tests for access, validation and marker choice.

## Note for the build
`fix/pilot-readiness` has uncommitted changes in the map and marker files. Keep them.
