# WhatsApp vendor inventory intake

**Date:** 2026-12-21  
**Status:** Approved for planning  
**Baseline:** `main` at `baf3813` (fetched 2026-12-21; local `main` matched `origin/main`)  
**Scope:** Vendor CSV intake over WhatsApp, full-replace availability, site and price updates, operator WhatsApp review notices, web visibility of the same upload

## Problem

Vendors already keep live site lists in spreadsheets and send those lists on WhatsApp. Atlas can import a sheet from the web, but that path is manual, the WhatsApp webhook only stores the raw event, and a vendor phone number is not linked to an organization. A new upload also leaves sites that disappeared from the sheet still marked available.

## Goals

1. A linked vendor sends a CSV on WhatsApp. Atlas stores that file, shows it on the web, and applies it to that vendor’s inventory automatically.
2. Availability is updated first, as a full replace of that vendor’s live list.
3. Matched sites then receive the rest of the sheet data. New rows create sites for that vendor only.
4. A price change is applied and also sent to the Skyarc operator WhatsApp number as a review notice.
5. An unknown or conflicting sender never writes inventory.
6. Holds and bookings already on flight campaigns stay in place.
7. Every scenario below is covered by automated tests, plus a dry-run end-to-end pass.

## Locked decisions

| Topic | Decision |
| --- | --- |
| Vendor identity | Exact WhatsApp sender number, already linked to one vendor organization |
| Unknown number | Hold the file, reply to the sender, notify the operator. No inventory write |
| Sheet header names another vendor | Hold the file and notify the operator. The phone link stays the authority |
| Availability | Full replace. Rows in the file are available. That vendor’s sites missing from the file are unavailable |
| Update order | Store file, resolve vendor, availability, other site data, then price |
| Price change | Apply the new rate and send the operator an informative WhatsApp notice |
| Bookings | Existing `HELD` and `BOOKED` windows on flight campaigns stay |
| Empty or unreadable file | Reject the upload. Do not mark the vendor’s whole list unavailable |
| File types in this slice | CSV is required. `.xlsx` is accepted on the same path because vendors already send workbooks |
| Guessed data | WhatsApp apply does not invent a rate or coordinates for a new site |

## Non-goals

- Inbound WhatsApp media-plan creation
- Customer or planner chat
- Auto-creating a vendor organization from an unknown number
- Clearing or rewriting campaign holds and bookings from a vendor sheet
- SMS, or a second inventory ledger outside Atlas

## Vendor identity

Skyarc links one or more WhatsApp numbers to a vendor organization on the admin organization page. Each number is stored once, in E.164 digits.

Decision order:

1. Normalize the sender number to digits.
2. Look up the active link for that exact number.
3. One active vendor organization owns the upload.
4. No link: hold the file. Reply that the number is not linked. Message the operator with the number and file name.
5. The sheet’s vendor title disagrees with the linked organization name: hold the file and message the operator.

A file name, city, or similar site codes can appear in the operator notice. They do not choose the vendor.

## Flow

```
Vendor WhatsApp
  -> Bridge webhook (signature check, store inbound event)
  -> Bridge downloads the document
  -> Pulse resolves the vendor through Atlas
  -> Atlas stores the CSV and shows it on the web import history
  -> Atlas full-replaces that vendor’s inventory
  -> Bridge replies to the vendor
  -> Bridge messages the operator when a price changed, a booking conflicted, or the sender was unresolved
```

Ownership stays as it is today:

- Atlas writes inventory, availability status, rates, phone links, and upload records.
- Pulse runs the conversation and calls Atlas and Bridge.
- Bridge owns Meta webhooks, media download, and message send.

## Full replace

The apply step is scoped to locations whose `organizationId` is the linked vendor and whose `archivedAt` is empty.

1. **Availability first.** Every matched or newly created row becomes `AVAILABLE`. Every other live site of that vendor becomes `UNAVAILABLE`.
2. **Other data next.** Update name, vendor media code, area, address, city, district, state, size, lighting, coordinates, and premium when the sheet provides them. Create a site when the row has no match and includes coordinates and a rate.
3. **Price last.** If card rate or discounted rate differs from the current rate card, write the new rate and record old amount, new amount, site name, and vendor media code.

Matching uses vendor media code inside the vendor organization, then site name inside that organization.

A site set to `UNAVAILABLE` drops out of new planning. Its existing `HELD` and `BOOKED` windows stay. If a newly unavailable site still has an active hold or booking, Atlas keeps those windows and adds that site to the operator notice.

A row in the file sets the site `AVAILABLE`. Flight planning still respects any remaining hold or booking window on that site.

## Messages

Vendor reply after a successful apply:

- Sites marked available
- Sites marked unavailable
- Sites created
- Rows skipped, with the reason
- Price changes applied, count only

Operator notice, sent to `OPS_WHATSAPP_E164`:

- Unknown sender, with number and file name
- Vendor-name mismatch
- Each price change: vendor, site, old rate, new rate
- Each unavailable site that still has an active hold or booking

## Web

- Admin organization detail: add and remove linked WhatsApp numbers.
- Locations import area: recent uploads for the signed-in vendor, and all uploads for internal users. Each row shows status, counts, and a download of the stored CSV.
- The existing web Import button stays. This slice adds the WhatsApp upload history beside it.

## Safety

- Apply runs in one database transaction per upload.
- A second delivery of the same WhatsApp message id does not apply twice.
- Vendors cannot apply another organization’s file. The phone link selects the organization.
- Missing Meta credentials keep Bridge in dry-run. The apply path still runs in local and staging tests, and outbound text is logged.

## End-to-end scenarios

1. Linked vendor sends a valid CSV. File appears on the web. Listed sites are available. Missing vendor sites are unavailable. Other vendors are unchanged.
2. Same vendor sends a shorter list. Dropped sites become unavailable.
3. A dropped site has an active flight booking. The booking remains. The operator receives a conflict notice. New plans treat the site as unavailable.
4. A row changes card rate. The new rate is stored. The operator receives old and new amounts.
5. Unknown number. No inventory change. Vendor and operator are both notified. The held file is visible to internal users.
6. Linked number, sheet title names a different vendor. No inventory change. Operator is notified.
7. Empty CSV, or a CSV with no readable site rows. No full replace.
8. Duplicate webhook delivery. Inventory changes once.
9. New site row with coordinates and rate is created for the linked vendor only.
10. New site row missing coordinates or rate is skipped and reported. Other valid rows still apply.
11. `.xlsx` vendor workbook on the same WhatsApp path updates that vendor the same way as CSV.
12. Dry-run mode with Meta credentials unset still applies inventory and records the outbound replies.
