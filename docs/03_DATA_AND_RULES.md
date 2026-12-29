# Data, deterministic rules and metrics

## Scenario
fixtures/demo.json is fictional. Snapshot: 2027-10-12 15:00 Europe/London (+01:00). All twelve records have UK trade date 2027-10-11. The illustrative model compares a local 16:00 readiness deadline on T+1 vs T+2 business day. This is NOT a regulatory or actual market/custodian cutoff. The explicit synthetic calendar covers 11–15 October only; do not silently infer market holidays or calculate beyond its range. Use supplied date/offset, not device locale. Show London time and zone. Date comparisons use validated ISO timestamps including offset. On-time means readiness time <= deadline.

## Input contract
Record ID is unique for row tracking. executionRef can repeat (duplicate flag). Ticker, counterparty, currencies and prices are fictional. Source fields: execution (quantity integer, priceMinor non-negative integer, currency, executionRef), allocation (quantity or null, priceMinor or null, currency or null), confirmationStatus (confirmed/pending), ssiStatus (valid/missing), tradeDate, scenarioReadyAt (timestamp or null). `scenarioReadyAt` is hypothetical outcome used ONLY by simulator. Record-level readiness is an illustrative proxy for ability to settle, NOT a real settlement result.
Price is per unit in minor currency units; notionalMinor = quantity * priceMinor (safe integer). Currency-specific currency minor amounts; never add unlike currencies without FX. No need to aggregate notional. Do not treat notional as losses.

## Rules (all flags independent unless stated)
| Code | Condition | Evidence |
|---|---|---|
| MISSING_ALLOCATION | allocation.quantity is null | execution.quantity vs allocation.quantity |
| QUANTITY_MISMATCH | allocation.quantity non-null and unequal | same |
| PRICE_MISMATCH | allocation.priceMinor non-null and unequal | execution.priceMinor vs allocation.priceMinor |
| CURRENCY_MISMATCH | allocation.currency non-null and unequal | execution.currency vs allocation.currency |
| MISSING_SSI | ssiStatus = missing | ssiStatus vs valid |
| PENDING_CONFIRMATION | confirmationStatus = pending | confirmationStatus vs confirmed |
| DUPLICATE_REFERENCE | executionRef occurs more than once across effective records | reference + sibling record IDs |

For missing allocation fixture, all allocation fields null. For optional intake, enforce allocation all-null or all-present, no partially invalid object. Never assume missing prices/currency match. Duplicate flag applies to *all* duplicate members; never silently drop a row or aggregate it as a distinct trade. Metrics call them records, not executed trades. One case per flagged record; multiple flags possible. Stable case key = record ID. Baseline sorted by severity, then deadline, then record ID.

## Priority
Compute minutes to deadline using snapshot asOf and selected cycle's illustrative deadline. Unresolved records only.
- Critical: deadline is reached/past, or <= 60 minutes remaining AND contains blocking flag {MISSING_SSI, DUPLICATE_REFERENCE, MISSING_ALLOCATION}.
- High: <= 60 minutes remaining without those blockers, OR >60 minutes with blocking flag.
- Medium: all other unresolved records.
- Clean: no flags, not assigned severity.
Boundary <= is inclusive. Priority is deterministic, not an AI prediction. Display signed/due status and avoid negative "remaining" text.

## Review workflow
New flagged record begins Open. Analyst can Acknowledge (state changes, flags remain). Correction is a separate explicit user action, with a review dialog specifying prefilled suggested corrected values, editable reason, and confirm. Simulated corrected allocation can match execution; confirm can become confirmed; SSI can become valid. Duplicate correction should require a user-entered unique hypothetical execution reference, with evidence/sibling context, not automatically invent one. Preserve original fields and log old/new values. Derive case status after reevaluation: if all flags disappear, Resolved; otherwise remain Open or Acknowledged. Cases indirectly cleared by duplicate correction can be marked Resolved by revalidation and record a linked audit event; user approves the correction first. Never mark on acknowledgement alone. Reopen if later correction produces flags. Show resolved history in queue state filter. Reset removes overlays and audit.

## KPIs (snapshot)
Total records = count of seed rows; unresolved exceptions = number of effective records with >=1 flag; flagged rule hits = total flags; readiness % = (total - unresolved)/total *100 (a reconciliation-readiness proxy, not settlement success). Display 1 decimal. Critical = unresolved cases with Critical severity. Acknowledged = unresolved + acknowledged. Resolved = previously flagged and now clean; never count initially clean as resolved. Avoid divide by zero for empty state.

## Simulator
Always uses baseline scenarioReadyAt, independent of analyst corrections, and chosen illustrative cutoff. User must see that distinction. For each cycle move tradeDate forward N business days using explicit calendar. Combine that date with local cutoff and offset. Count known ready on/before deadline as on time; known ready after deadline as late; null as unknown (do not count as late or on time). Display counts and percentages over all rows with unknown explicit. Compare identical rows; no claim of actual settlement or cost savings. For unsupported calendar date show clear error, not guessed dates. User may adjust cutoff (valid HH:mm) and return to baseline; use baseline settings in golden tests.

## Golden tests
See fixtures/expected.json. At baseline T+1: 12 records, 8 unresolved cases, 8 flags, 4 clean, readiness 33.3%, 4 Critical (003,007,008,011), 4 High (002,004,005,006), zero Medium. T+2: 4 High blockers, 4 Medium non-blockers. Simulator baseline T+1 9 on time / 3 late / 0 unknown; T+2 11 on time / 1 late / 0 unknown. Equality at 16:00 counts on time.
