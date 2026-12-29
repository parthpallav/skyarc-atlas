# Map ad schedule (step 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Artwork (image, GIF, video) per screen and slot with dates, edited by clicking a board on the map.

**Architecture:** New `MapAd` table. A still poster is stored in the row; GIF and video files go to the existing storage provider. Both are served by the authenticated API, so no storage CORS and no public links.

**Spec:** docs/superpowers/specs/2026-12-27-map-schedule-backoffice-design.md

## Global Constraints
- Dates are `YYYY-MM-DD` in India time; start and end included; empty end = until changed.
- No two entries overlap on one screen and slot; the error names the clash.
- GIF up to 10 MB; MP4/WebM up to 20 MB and 30 s; images up to 5 MB before shrinking.
- At most 4 boards animate. Map refreshes every 30 s.
- Only internal staff read or write in step 1 (advertiser view is step 4).
- Commit only when the owner asks.

## Deviations from the spec
- Images are shrunk in the browser and kept in the row (as today), not in file storage.
- Files travel through the API instead of direct to R2, so no CORS setup.

## Review Focus
- Start date after end date: rejected.
- File whose bytes are not what its type says: rejected.
- Browser without GIF decoding: shows the first frame.
- Screen deleted: its entries go with it.
- Entry added for another location's screen: authorised against that screen's location.

## Tasks
- [ ] **1. Rules** (`packages/shared/src/map-ads.ts`, test `services/api/src/tests/map-ads-rules.test.ts`): `indiaDate(ms)`, `isLiveOn(ad, day)`, `findClash(ads, candidate)`, `mediaProblem(type, bytes, head)`.
- [ ] **2. Table** `MapAd`, migration `0017_map_ads` that also copies today's `LocationMapLogo` logos to each location's first screen.
- [ ] **3. API** (`modules/locations/map-ads.ts`, test `map-ads.test.ts`): `GET /map-ads/live?day=`, `GET /locations/:id/map-ads`, `POST /map-ads`, `PATCH /map-ads/:id`, `DELETE /map-ads/:id`, `PUT /map-ads/:id/media`, `GET /map-ads/:id/media`. Storage gains `getObject`.
- [ ] **4. Client** methods in `packages/api-client`.
- [ ] **5. Maps** show each face's own screen; GIF and video play on up to 4 boards.
- [ ] **6. Panel**: click a board, drop a file on a slot; edit dates, brand, fit, seconds; preview date; undo.
- [ ] **7. Check** on a temporary copy of the data with mock storage, then apply the migration locally.
