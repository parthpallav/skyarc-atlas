# Pilot readiness fixes (branch fix/pilot-readiness)

Source: production walkthrough of 2026-12-14. Layout stays; features stay.

1. Money: one pricing function (IST calendar days) for generate, add, swap, requests, alternatives, PDF, Excel. Reprice script for stored plans.
2. Access: customer and vendor scoping on plan list, detail, exports and site history. Campaign can be linked to a client organisation.
3. Holds and approval: longer plan holds, no holds on unchosen proposals, swap resets approval, vendor approval on by default.
4. PDF and Excel: correct city, objective, claims, GST, labels, artwork guidance.
5. Planner quality: fill the preferred site count with a real format and corridor mix; rank by score; fix area counts.
6. Presentation: labelled per-site illustrations, plan summary and attention notes, swap deltas, layout bugs.

Each step: failing test first, then code, then full test and typecheck.
