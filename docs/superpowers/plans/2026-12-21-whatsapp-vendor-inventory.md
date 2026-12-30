# WhatsApp Vendor Inventory Intake Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a linked vendor send a CSV on WhatsApp so Atlas stores the file, full-replaces that vendor’s live inventory, updates site data and prices, and messages the operator when a price changes or a booking conflicts.

**Architecture:** Bridge receives the WhatsApp document and downloads it. Pulse resolves the conversation and calls Atlas. Atlas owns phone links, the stored upload, and the inventory write. Availability is a full replace for that vendor only. Existing flight holds and bookings stay.

**Tech Stack:** Fastify, Prisma, PostgreSQL, Next.js, WhatsApp Cloud API via Bridge, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-21-whatsapp-vendor-inventory-design.md`

**Baseline:** `main` at `baf3813`. Fetch `origin/main` again before implementation starts.

## Global Constraints

- Atlas is the only writer of inventory, availability status, rate cards, phone links, and upload records.
- Pulse orchestrates. Bridge owns Meta webhooks, media download, and sends.
- Vendor identity is the exact linked WhatsApp number.
- Availability is a full replace: rows in the file are `AVAILABLE`; that vendor’s other live sites are `UNAVAILABLE`.
- Apply availability before other fields, and prices after other fields.
- A price change is applied and also sent to `OPS_WHATSAPP_E164`.
- Existing `HELD` and `BOOKED` windows stay.
- An empty file, unknown number, or vendor-name mismatch writes no inventory.
- WhatsApp apply does not invent a rate or coordinates for a new site.
- CSV is required. `.xlsx` uses the same apply path.
- Customer responses and vendor replies do not include other vendors’ rates.
- Tests first, then implementation, then `pnpm --filter @skyarc/api test`, Pulse tests, Bridge tests, web tests, and typecheck.
- CI runs `pnpm test` with no Postgres. Unit tests mock Prisma. Database apply checks and the 12-scenario script run locally against Docker Postgres.

---

## File map

| File | Responsibility |
| --- | --- |
| `prisma/schema.prisma` | `VendorWhatsAppLink`, `VendorSheetUpload` |
| `prisma/migrations/0013_whatsapp_vendor_inventory/migration.sql` | SQL for the two tables |
| `packages/validation/src/index.ts` | Phone-link and upload-apply schemas |
| `packages/inventory-sheet/` | Shared CSV and workbook parser |
| `services/api/src/lib/inventory/full-replace.ts` | Pure full-replace planner |
| `services/api/src/modules/inventory/vendor-sheet-routes.ts` | Phone links, upload history, internal apply |
| `services/api/src/tests/vendor-sheet-replace.test.ts` | Full-replace and booking-safety tests |
| `services/bridge/src/providers/whatsapp-cloud.ts` | Download inbound media |
| `services/bridge/src/app.ts` | Hand a document webhook to Pulse |
| `services/pulse/src/lib/vendor-sheet-intake.ts` | Conversation: resolve, apply, reply |
| `services/pulse/src/tests/vendor-sheet-intake.test.ts` | Intake scenarios with fake Atlas and Bridge |
| `apps/web/src/app/(app)/admin/organizations/[id]/page.tsx` | Link vendor WhatsApp numbers |
| `apps/web/src/app/(app)/locations/page.tsx` | Show recent vendor sheet uploads |
| `docs/architecture/PULSE_BRIDGE_RUNBOOK.md` | Operator number, webhook, dry-run |

---

### Task 1: Phone links and upload records

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/0013_whatsapp_vendor_inventory/migration.sql`
- Test: `services/api/src/tests/vendor-whatsapp-link.test.ts`

**Interfaces:**
- Produces: `VendorWhatsAppLink { id, organizationId, e164, label, active }`
- Produces: `VendorSheetUpload { id, organizationId, fromE164, providerMessageId, filename, csvText, status, summaryJson }`
- `e164` is unique. `providerMessageId` is unique when present.
- Upload `status` values: `held_unmatched`, `held_mismatch`, `applied`, `rejected_empty`, `failed`

- [ ] **Step 1: Write the failing migration test**

```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("whatsapp vendor inventory migration", () => {
  it("creates a unique phone link and a unique provider message id", () => {
    const sql = readFileSync(
      new URL("../../../../prisma/migrations/0013_whatsapp_vendor_inventory/migration.sql", import.meta.url),
      "utf8"
    );
    expect(sql).toContain('CREATE TABLE "VendorWhatsAppLink"');
    expect(sql).toContain('CREATE UNIQUE INDEX "VendorWhatsAppLink_e164_key"');
    expect(sql).toContain('CREATE TABLE "VendorSheetUpload"');
    expect(sql).toContain('CREATE UNIQUE INDEX "VendorSheetUpload_providerMessageId_key"');
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `pnpm --filter @skyarc/api test src/tests/vendor-whatsapp-link.test.ts`  
Expected: FAIL because the migration file is missing.

- [ ] **Step 3: Add the models and migration**

Add to `prisma/schema.prisma`:

```prisma
model VendorWhatsAppLink {
  id             String   @id @default(uuid()) @db.Uuid
  organizationId String   @db.Uuid
  e164           String   @unique
  label          String?
  active         Boolean  @default(true)
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt

  organization Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)

  @@index([organizationId])
}

model VendorSheetUpload {
  id                String   @id @default(uuid()) @db.Uuid
  organizationId    String?  @db.Uuid
  fromE164          String
  providerMessageId String?  @unique
  filename          String
  csvText           String
  status            String
  summaryJson       Json     @default("{}")
  createdAt         DateTime @default(now())
  appliedAt         DateTime?

  organization Organization? @relation(fields: [organizationId], references: [id], onDelete: SetNull)

  @@index([organizationId, createdAt(sort: Desc)])
  @@index([fromE164, createdAt(sort: Desc)])
}
```

Add the matching relations on `Organization`. Write `prisma/migrations/0013_whatsapp_vendor_inventory/migration.sql` with the same tables, unique indexes, and foreign keys.

- [ ] **Step 4: Generate the client and rerun the test**

Run: `pnpm db:generate && pnpm --filter @skyarc/api test src/tests/vendor-whatsapp-link.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add prisma/schema.prisma prisma/migrations/0013_whatsapp_vendor_inventory/migration.sql services/api/src/tests/vendor-whatsapp-link.test.ts
git commit -m "feat: store vendor WhatsApp links and sheet uploads"
```

---

### Task 2: Shared sheet parser

**Files:**
- Create: `packages/inventory-sheet/package.json`
- Create: `packages/inventory-sheet/src/parse-vendor-sheet.ts`
- Create: `packages/inventory-sheet/src/index.ts`
- Create: `packages/inventory-sheet/src/parse-vendor-sheet.test.ts`
- Modify: `pnpm-workspace.yaml` only if `packages/*` is not already included
- Modify: `apps/web/src/lib/excel-importer.ts` to call the shared parser for workbook rows

**Interfaces:**
- Produces: `parseVendorSheet({ filename, bytes }): VendorSheetParseResult`
- `VendorSheetParseResult`: `{ vendorTitle?: string, rows: VendorSheetRow[], errors: string[] }`
- `VendorSheetRow`: `{ vendorMediaCode?: string, name: string, area?: string, locationDescription?: string, city?: string, district?: string, state?: string, latitude?: number, longitude?: number, mediaType?: string, widthFt?: number, heightFt?: number, sqft?: number, lightingType?: string, cardRateAmount?: number, discountedRateAmount?: number, premium?: boolean }`
- CSV and `.xlsx` both return this shape.
- A missing latitude stays missing. The parser does not fill a city-center coordinate.

- [ ] **Step 1: Write the failing parser test**

```ts
import { describe, expect, it } from "vitest";
import { parseVendorSheet } from "./parse-vendor-sheet.js";

const csv = `Webpulse Media
IID,Media Type,Area,Location,Latitude,Longitude,Card Rate
G-0029,GANTRY,Kalawad Road,Near AG Chowk,22.2738,70.7573,150000
`;

describe("parseVendorSheet", () => {
  it("reads a vendor CSV and keeps the title", () => {
    const result = parseVendorSheet({
      filename: "rajkot.csv",
      bytes: new TextEncoder().encode(csv).buffer,
    });
    expect(result.errors).toEqual([]);
    expect(result.vendorTitle).toBe("Webpulse Media");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.vendorMediaCode).toBe("G-0029");
    expect(result.rows[0]?.cardRateAmount).toBe(150000);
    expect(result.rows[0]?.latitude).toBeCloseTo(22.2738, 3);
  });

  it("returns no rows for an empty file", () => {
    const result = parseVendorSheet({
      filename: "empty.csv",
      bytes: new TextEncoder().encode("").buffer,
    });
    expect(result.rows).toEqual([]);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `pnpm --filter @skyarc/inventory-sheet test`  
Expected: FAIL because the package is missing.

- [ ] **Step 3: Implement the parser**

Create the package with `exceljs` for `.xlsx` and a CSV reader for `.csv`. Reuse the existing header aliases from `apps/web/src/lib/excel-importer.ts` (`IID`, `Vendor Media Code`, `Card Rate`, `Latitude`, `Longitude`, `Media Type`, `Area`, `Location`). Detect the vendor title from the first non-header cell, the same way the web importer does today. Leave coordinates undefined when the sheet omits them.

- [ ] **Step 4: Point the web importer at the shared parser and rerun tests**

Run: `pnpm --filter @skyarc/inventory-sheet test && pnpm --filter @skyarc/web test`  
Expected: PASS, including the existing Excel import tests.

- [ ] **Step 5: Commit**

```bash
git add packages/inventory-sheet apps/web/src/lib/excel-importer.ts pnpm-workspace.yaml pnpm-lock.yaml
git commit -m "feat: parse vendor CSV and workbook sheets in one package"
```

---

### Task 3: Full-replace planner

**Files:**
- Create: `services/api/src/lib/inventory/full-replace.ts`
- Test: `services/api/src/tests/vendor-sheet-replace.test.ts`

**Interfaces:**
- Consumes: `VendorSheetRow` from Task 2
- Produces: `planVendorFullReplace(input): VendorFullReplacePlan`
- Input sites: `{ id, name, vendorMediaCode, status, cardRateAmount, hasActiveHoldOrBooking }[]`
- Plan: `{ makeAvailable: string[], makeUnavailable: string[], create: VendorSheetRow[], updates: Array<{ locationId: string, row: VendorSheetRow }>, priceChanges: Array<{ locationId: string, name: string, vendorMediaCode?: string, oldAmount: number, newAmount: number }>, bookingConflicts: Array<{ locationId: string, name: string }>, skipped: Array<{ row: VendorSheetRow, reason: string }> }`
- Match by `vendorMediaCode`, then by `name`.
- A new row without latitude, longitude, or a rate goes to `skipped`.
- Price uses `cardRateAmount` when present, otherwise `discountedRateAmount`.

- [ ] **Step 1: Write the failing planner tests**

```ts
import { describe, expect, it } from "vitest";
import { planVendorFullReplace } from "../lib/inventory/full-replace.js";

const existing = [
  { id: "a", name: "Kalawad Gantry", vendorMediaCode: "G-0029", status: "AVAILABLE", cardRateAmount: 150000, hasActiveHoldOrBooking: false },
  { id: "b", name: "Ring Road Unipole", vendorMediaCode: "G-1507", status: "AVAILABLE", cardRateAmount: 180000, hasActiveHoldOrBooking: true },
];

describe("planVendorFullReplace", () => {
  it("marks listed sites available and missing sites unavailable", () => {
    const plan = planVendorFullReplace({
      existing,
      rows: [{ name: "Kalawad Gantry", vendorMediaCode: "G-0029", latitude: 22.27, longitude: 70.75, cardRateAmount: 160000 }],
    });
    expect(plan.makeAvailable).toEqual(["a"]);
    expect(plan.makeUnavailable).toEqual(["b"]);
    expect(plan.priceChanges).toEqual([
      { locationId: "a", name: "Kalawad Gantry", vendorMediaCode: "G-0029", oldAmount: 150000, newAmount: 160000 },
    ]);
    expect(plan.bookingConflicts).toEqual([{ locationId: "b", name: "Ring Road Unipole" }]);
  });

  it("skips a new row that has no coordinates", () => {
    const plan = planVendorFullReplace({
      existing,
      rows: [{ name: "New Site", vendorMediaCode: "N-1", cardRateAmount: 90000 }],
    });
    expect(plan.create).toEqual([]);
    expect(plan.skipped[0]?.reason).toMatch(/coordinates/i);
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `pnpm --filter @skyarc/api test src/tests/vendor-sheet-replace.test.ts`  
Expected: FAIL with `planVendorFullReplace` missing.

- [ ] **Step 3: Implement `planVendorFullReplace`**

Write the pure function in `services/api/src/lib/inventory/full-replace.ts`. Do not touch the database in this task.

- [ ] **Step 4: Rerun the planner tests**

Run: `pnpm --filter @skyarc/api test src/tests/vendor-sheet-replace.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/api/src/lib/inventory/full-replace.ts services/api/src/tests/vendor-sheet-replace.test.ts
git commit -m "feat: plan vendor full-replace availability and price changes"
```

---

### Task 4: Atlas apply, phone lookup, and upload history

**Files:**
- Modify: `packages/config/src/index.ts` to add optional `ATLAS_SERVICE_TOKEN`
- Modify: `packages/validation/src/index.ts`
- Create: `services/api/src/modules/inventory/vendor-sheet-routes.ts`
- Modify: `services/api/src/app.ts` to register the new routes
- Modify: `services/api/src/modules/inventory/routes.ts` only if shared create helpers must be exported
- Test: `services/api/src/tests/vendor-sheet-apply.test.ts`

**Interfaces:**
- `GET /api/v1/internal/whatsapp/vendor?e164=` with `Authorization: Bearer ATLAS_SERVICE_TOKEN` returns `{ organizationId, organizationName }` or 404.
- `POST /api/v1/internal/inventory/vendor-sheet` with the same token. Body: `{ fromE164, providerMessageId, filename, csvText }`.
- Apply result: `{ status, uploadId, availableCount, unavailableCount, createdCount, skipped, priceChanges, bookingConflicts }`.
- Admin JWT routes: `GET/POST/DELETE /api/v1/organizations/:id/whatsapp-links`.
- Signed-in routes: `GET /api/v1/inventory/vendor-sheet-uploads` and `GET /api/v1/inventory/vendor-sheet-uploads/:id/file`. Vendors see their organization only. Internal users see every upload, including held files.
- Duplicate `providerMessageId` returns the original result and does not apply again.
- Empty parse result stores `rejected_empty` and changes no inventory.
- Unknown number stores `held_unmatched`.
- Title mismatch stores `held_mismatch`. Title match is case-insensitive and accepts either name containing the other, the same rule the current web import uses.
- Apply order inside one transaction: availability status, other fields, then new rate cards.
- Existing `AvailabilityWindow` rows are left unchanged.
- A new site is created with the same location, screen, inventory, and rate-card shape as `POST /inventories/import-batch`, using the sheet rate and coordinates.

- [ ] **Step 1: Write the failing apply tests with Prisma mocked**

`vendor-sheet-apply.test.ts` builds the Fastify app with `prisma` mocked, the same way other API unit tests avoid a database. Cover:

1. Linked number returns `applied` and asks the mock to set listed sites `AVAILABLE` and missing vendor sites `UNAVAILABLE`.
2. A `BOOKED` window update is never issued.
3. A rate change returns `priceChanges` with old and new amounts.
4. Unknown number returns `held_unmatched` and performs no inventory update.
5. Mismatched vendor title returns `held_mismatch`.
6. Empty CSV returns `rejected_empty`.
7. The same `providerMessageId` returns the stored result and does not apply again.
8. The mock is never asked to update another organization’s sites.

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm --filter @skyarc/api test src/tests/vendor-sheet-apply.test.ts`  
Expected: FAIL with 404 on the new routes.

- [ ] **Step 3: Implement the routes**

Register `vendorSheetRoutes` under `API_PREFIX`. Check `ATLAS_SERVICE_TOKEN` on the two internal routes. Reuse `planVendorFullReplace`. Persist the upload row before applying so the web history can show held files.

- [ ] **Step 4: Rerun the apply tests**

Run: `pnpm --filter @skyarc/api test src/tests/vendor-sheet-apply.test.ts`  
Expected: PASS

Database confirmation of these writes belongs to Task 8, which runs only when `DATABASE_URL` points at Docker Postgres.

- [ ] **Step 5: Commit**

```bash
git add packages/config/src/index.ts packages/validation/src/index.ts services/api/src/modules/inventory/vendor-sheet-routes.ts services/api/src/app.ts services/api/src/tests/vendor-sheet-apply.test.ts
git commit -m "feat: apply vendor WhatsApp sheets as a full inventory replace"
```

---

### Task 5: Bridge document download and Pulse handoff

**Files:**
- Modify: `services/bridge/src/env.ts`
- Modify: `services/bridge/src/providers/whatsapp-cloud.ts`
- Modify: `services/bridge/src/app.ts`
- Modify: `services/bridge/src/tests/whatsapp-provider.test.ts`
- Create: `services/bridge/src/tests/whatsapp-inbound-document.test.ts`
- Modify: `.env.example`
- Modify: `docs/architecture/PULSE_BRIDGE_RUNBOOK.md`

**Interfaces:**
- Produces: `downloadWhatsAppMedia(env, mediaId): Promise<{ bytes: Buffer, mimeType: string, filename?: string }>`
- Produces: `extractInboundDocument(payload): { fromE164, providerMessageId, mediaId, filename, mimeType } | null`
- After a signed webhook stores `InboundEvent`, Bridge posts `{ fromE164, providerMessageId, mediaId, filename, mimeType }` to Pulse `POST /v1/internal/whatsapp/vendor-sheet` with `BRIDGE_SERVICE_TOKEN` when a document is present.
- Add `PULSE_INTERNAL_URL` to Bridge env, default `http://127.0.0.1:3003`.
- Dry-run download returns a fixture only in tests. Production dry-run without a token records the inbound event and skips download.

- [ ] **Step 1: Write the failing extraction and handoff tests**

```ts
import { describe, expect, it } from "vitest";
import { extractInboundDocument } from "../providers/whatsapp-cloud.js";

describe("extractInboundDocument", () => {
  it("reads the sender, message id, and document media id", () => {
    const extracted = extractInboundDocument({
      entry: [{
        changes: [{
          value: {
            messages: [{
              from: "919800000001",
              id: "wamid.1",
              type: "document",
              document: { id: "media-1", filename: "sites.csv", mime_type: "text/csv" },
            }],
          },
        }],
      }],
    });
    expect(extracted).toEqual({
      fromE164: "919800000001",
      providerMessageId: "wamid.1",
      mediaId: "media-1",
      filename: "sites.csv",
      mimeType: "text/csv",
    });
  });
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `pnpm --filter @skyarc/bridge test src/tests/whatsapp-inbound-document.test.ts`  
Expected: FAIL because `extractInboundDocument` is missing.

- [ ] **Step 3: Implement download, extraction, and Pulse handoff**

Keep signature verification as it is. Download uses `GET https://graph.facebook.com/v21.0/{mediaId}` and then the returned URL, both with `WHATSAPP_TOKEN`. Add an authenticated Bridge route `POST /v1/media/whatsapp` so Pulse can ask Bridge to download by media id. Pulse should not hold the Meta token.

- [ ] **Step 4: Rerun Bridge tests**

Run: `pnpm --filter @skyarc/bridge test`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/bridge .env.example docs/architecture/PULSE_BRIDGE_RUNBOOK.md
git commit -m "feat: download inbound WhatsApp inventory documents"
```

---

### Task 6: Pulse intake conversation

**Files:**
- Modify: `services/pulse/src/env.ts` to add `ATLAS_SERVICE_TOKEN` and `OPS_WHATSAPP_E164`
- Modify: `services/pulse/src/lib/atlas-client.ts`
- Modify: `services/pulse/src/lib/bridge-client.ts`
- Create: `services/pulse/src/lib/vendor-sheet-intake.ts`
- Modify: `services/pulse/src/app.ts`
- Test: `services/pulse/src/tests/vendor-sheet-intake.test.ts`
- Modify: `.env.example`

**Interfaces:**
- `handleVendorSheetIntake(deps, inbound)` downloads the file through Bridge, posts CSV text to Atlas, then sends replies.
- Vendor success text lists available, unavailable, created, and skipped counts.
- Operator text is sent when `priceChanges` or `bookingConflicts` is non-empty, and when status is `held_unmatched` or `held_mismatch`.
- Operator text for a price change includes vendor name, site name, old rate, and new rate.
- Unknown sender reply: `This WhatsApp number is not linked to a vendor on Atlas yet. Skyarc will link it before the sheet can update inventory.`

- [ ] **Step 1: Write the failing intake tests with fake Atlas and Bridge**

```ts
import { describe, expect, it, vi } from "vitest";
import { handleVendorSheetIntake } from "../lib/vendor-sheet-intake.js";

describe("handleVendorSheetIntake", () => {
  it("applies a linked vendor sheet and notifies the operator of a price change", async () => {
    const send = vi.fn(async () => ({ id: "msg", dryRun: true }));
    const result = await handleVendorSheetIntake(
      {
        download: async () => ({ csvText: "IID,Card Rate\nG-0029,160000\n", filename: "sites.csv" }),
        apply: async () => ({
          status: "applied",
          availableCount: 1,
          unavailableCount: 1,
          createdCount: 0,
          skipped: [],
          priceChanges: [{ name: "Kalawad Gantry", oldAmount: 150000, newAmount: 160000 }],
          bookingConflicts: [],
          organizationName: "Webpulse",
        }),
        send,
        opsE164: "919811111111",
      },
      { fromE164: "919800000001", providerMessageId: "wamid.1", mediaId: "media-1", filename: "sites.csv" }
    );
    expect(result.status).toBe("applied");
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ toE164: "919800000001" }));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      toE164: "919811111111",
      text: expect.stringContaining("150000"),
    }));
  });
});
```

Add cases for unknown sender, booking conflict notice, and rejected empty file.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `pnpm --filter @skyarc/pulse test src/tests/vendor-sheet-intake.test.ts`  
Expected: FAIL because the intake module is missing.

- [ ] **Step 3: Implement intake and the internal Pulse route**

`POST /v1/internal/whatsapp/vendor-sheet` requires `BRIDGE_SERVICE_TOKEN`. Convert downloaded bytes to CSV text. For `.xlsx`, parse with `@skyarc/inventory-sheet` and send normalized CSV text to Atlas so the stored file is reviewable on the web.

- [ ] **Step 4: Rerun Pulse tests**

Run: `pnpm --filter @skyarc/pulse test`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add services/pulse .env.example
git commit -m "feat: apply vendor WhatsApp sheets and notify the operator"
```

---

### Task 7: Web phone links and upload history

**Files:**
- Modify: `packages/api-client/src/index.ts`
- Modify: `apps/web/src/app/(app)/admin/organizations/[id]/page.tsx`
- Modify: `apps/web/src/app/(app)/locations/page.tsx`
- Create: `apps/web/src/components/vendor-sheet-uploads.tsx`
- Test: `apps/web/src/tests/vendor-sheet-uploads.test.ts` if the web package already tests components; otherwise cover the client methods in an API test and verify the pages in the browser during Task 8

**Interfaces:**
- Admin organization page lists linked numbers and can add or remove one.
- Locations page shows recent uploads: filename, status, available count, unavailable count, price-change count, and a download link.
- Vendors see their own uploads. Internal users see held unmatched uploads as well.

- [ ] **Step 1: Add API client methods and the admin link form**

Add `listVendorWhatsAppLinks`, `addVendorWhatsAppLink`, `removeVendorWhatsAppLink`, `listVendorSheetUploads`, and `downloadVendorSheetUpload`.

- [ ] **Step 2: Render upload history on the locations page**

Place `VendorSheetUploads` next to the existing Import button. Show held status in plain language: `Waiting for Skyarc to link this number`.

- [ ] **Step 3: Typecheck**

Run: `pnpm --filter @skyarc/web typecheck && pnpm --filter @skyarc/api-client typecheck`  
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add packages/api-client apps/web/src
git commit -m "feat: show vendor WhatsApp uploads and linked numbers"
```

---

### Task 8: End-to-end scenario pass

**Files:**
- Create: `scripts/vendor-sheet-e2e.ts`
- Modify: `docs/architecture/PULSE_BRIDGE_RUNBOOK.md` with the dry-run command

**Interfaces:**
- The script posts a signed or test webhook payload through Bridge, with Meta credentials unset, and asserts Atlas inventory plus recorded outbound messages.

Run every scenario from the spec:

1. Linked vendor, valid CSV, web history shows the file, listed sites available, missing vendor sites unavailable, other vendors unchanged.
2. Shorter second list marks dropped sites unavailable.
3. Dropped site with an active flight booking keeps the booking and creates an operator conflict notice.
4. Card-rate change stores the new rate and sends old and new amounts to the operator.
5. Unknown number writes nothing and notifies vendor and operator.
6. Vendor-name mismatch writes nothing and notifies the operator.
7. Empty CSV does not full-replace.
8. Duplicate message id applies once.
9. New row with coordinates and rate creates a site for the linked vendor only.
10. New row missing coordinates or rate is skipped; other valid rows still apply.
11. `.xlsx` workbook follows the same apply path.
12. Dry-run with Meta credentials unset still applies inventory and records replies.

- [ ] **Step 1: Write the dry-run script covering scenarios 1 through 12**

The script requires Docker Postgres. It seeds one vendor, two sites, one booked flight window, and one linked number. It then posts each fixture and asserts database status plus outbound message previews. CI keeps running the unit suites; this script is the local end-to-end gate.

- [ ] **Step 2: Run the automated suites and the script**

```bash
git fetch origin main
pnpm --filter @skyarc/inventory-sheet test
pnpm --filter @skyarc/api test
pnpm --filter @skyarc/bridge test
pnpm --filter @skyarc/pulse test
pnpm --filter @skyarc/web test
pnpm typecheck
docker compose -f docker-compose.dev.yml up -d
pnpm db:push
pnpm exec tsx scripts/vendor-sheet-e2e.ts
```

Expected: every command exits 0, and the script prints `12 scenarios passed`.

- [ ] **Step 3: Browser check**

Open the admin organization page, link a number, open Locations, and confirm the upload history shows the dry-run file and its counts.

- [ ] **Step 4: Commit**

```bash
git add scripts/vendor-sheet-e2e.ts docs/architecture/PULSE_BRIDGE_RUNBOOK.md
git commit -m "test: cover vendor WhatsApp inventory scenarios end to end"
```

---

## Review checklist

- Phone link is the only vendor decision.
- Full replace is limited to the linked vendor.
- Availability writes happen before site fields and prices.
- Price changes message the operator and still apply.
- Flight holds and bookings remain.
- Unknown, mismatched, empty, and duplicate uploads write no extra inventory.
- Web shows the stored file and the apply result.
- All 12 scenarios pass on latest `main`.
