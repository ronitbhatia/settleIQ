# SettleIQ

**Post-trade exception review and T+1 readiness simulation for UK equities**

[Open the demo](https://ronitbhatia.github.io/settleIQ/) · [Investigate a missing SSI](https://ronitbhatia.github.io/settleIQ/#/case/TRD-003) · [Compare settlement cycles](https://ronitbhatia.github.io/settleIQ/#/simulator)

[![Application checks](https://github.com/ronitbhatia/settleIQ/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ronitbhatia/settleIQ/actions/workflows/ci.yml)
[![Pages deployment](https://github.com/ronitbhatia/settleIQ/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/ronitbhatia/settleIQ/actions/workflows/deploy.yml)

A shorter settlement cycle leaves operations teams less time to investigate discrepancies. SettleIQ shows which records need attention first, the source fields behind each decision, and how a verified correction changes the queue.

**Try it in your browser.** No account or installation required. This independent prototype uses fictional records throughout. Every review action stays in your browser.

[![SettleIQ dashboard showing priority cases, exception counts and the T+1 versus T+2 comparison](docs/screenshots/desktop.png)](https://ronitbhatia.github.io/settleIQ/)

[Mobile screenshot](docs/screenshots/mobile.png) · [Business rules](docs/03_DATA_AND_RULES.md) · [Synthetic dataset](fixtures/demo.json) · [Expected results](fixtures/expected.json)

## What changes under T+1?

At the frozen snapshot of **12 October 2027, 15:00 London time**, eight of twelve records have unresolved discrepancies. Moving the deadline forward one business day increases urgency even though the underlying records stay the same.

| Measure | T+2 | T+1 |
| --- | ---: | ---: |
| Unresolved records | 8 | 8 |
| Critical / high / medium | 0 / 4 / 4 | 4 / 4 / 0 |
| Hypothetically ready by 16:00 | 11 | 9 |
| Hypothetically late | 1 | 3 |
| Unknown | 0 | 0 |

The two additional late records illustrate the effect of a shorter window on this specific dataset. The 16:00 cutoff is illustrative. The comparison makes no prediction about actual settlement outcomes.

## A 75-second walkthrough

| Time | Action | What to look for |
| --- | --- | --- |
| 0–15s | Open **Overview** and reset the demo if needed. Select **Critical**. | Four records have blocking issues with 60 minutes left. |
| 15–30s | Open **TRD-003** and select the SSI evidence. Choose **Acknowledge**. | Standing settlement instructions are missing. Acknowledgement starts review and leaves the flag active. |
| 30–45s | Choose **Record simulated correction**, review the change from missing to valid, enter “Verified synthetic SSI” and confirm. | The original record remains visible beside the corrected value. |
| 45–60s | Open **Audit log**, then **Overview**. | Two events explain the review. Unresolved cases fall to seven and validation readiness rises from 33.3% to 41.7%. |
| 60–75s | Open **T+1 simulator**, change the cutoff to 15:00 and apply. Reset the demo afterward. | Eight records now miss the T+1 cutoff. Both cycles use the same original hypotheses. |

For a second example, open [TRD-007](https://ronitbhatia.github.io/settleIQ/#/case/TRD-007). It shares an execution reference with TRD-008. Enter a unique fictional reference and confirm the correction. The engine rechecks both records and logs the linked resolution.

## Engineering decisions

SettleIQ is a static React and TypeScript application built with Vite. The domain engine runs entirely in the browser. It has no dependency on a server, database, telemetry service or model provider.

```mermaid
flowchart LR
  F[Bundled synthetic records] --> O[Observed fields]
  O --> R[Reconciliation and priority]
  A[Local review actions] --> R
  R --> Q[Queue and explorer]
  R --> E[Evidence and audit history]
  F --> H[Hypothetical ready times]
  H --> S[Cycle comparison]
  C[Business dates and deadlines] --> R
  C --> S
```

| Decision | Implementation |
| --- | --- |
| Keep priority explainable | [Seven deterministic checks](src/domain.ts) compare allocation, execution, confirmation, SSI and reference uniqueness. Every duplicate member is flagged. One record can have multiple flags. |
| Preserve source evidence | [Case review](src/detail.tsx) displays original and effective values. Corrections require explicit confirmation and a reason. A case resolves only when revalidation clears every flag. |
| Separate observations from assumptions | The queue receives observed fields only. The simulator reads baseline hypothetical timestamps independently of corrections. The header changes the queue cycle. The cutoff control changes the simulation. |
| Keep amounts precise | Prices use integer minor units. The application never aggregates amounts across different currencies. |
| Make review reproducible | [Local state](src/data.ts) stores versioned actions and settings. Replay reconstructs the current view. Invalid saved data triggers a recovery notice. Audit timestamps use browser event time in UTC. |
| Support investigation | [Searchable tables](src/views.tsx) preserve filters in hash routes and export matching rows with CSV quoting and formula neutralisation. |

### How to interpret the numbers

- **Validation readiness** is the percentage of records with zero active flags. It includes records that passed initially and records cleared through review.
- **Priority** depends on time remaining and the presence of a blocker. Missing allocations, missing SSI and duplicate references become critical at 60 minutes or less. At the deadline every unresolved case becomes critical.
- **Scenario readiness** counts a record as on time when its hypothetical ready time is at or before the deadline. Unknown timestamps stay separate. All records remain in the percentage denominator.

## Run and test locally

Use Node.js 22.18 or a newer 22.x release and npm. The lockfile is included.

```sh
git clone https://github.com/ronitbhatia/settleIQ.git
cd settleIQ
npm ci
npm run dev
```

Open the URL printed by Vite. For a production preview, run `npm run build` followed by `npm run serve` and visit [the local project path](http://127.0.0.1:4173/settleiq/). Stop the preview before running the local browser suite.

### Quality checks

Playwright uses installed Google Chrome on macOS. On Linux and Windows, install Chromium with `npx playwright install chromium`.

```sh
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e
npm run smoke
```

[Vitest](src/domain.test.ts) checks the golden fixture, deadline boundaries, duplicate corrections, state recovery and CSV safety. [Playwright](e2e/demo.spec.ts) exercises the built site under a project subpath, including keyboard interaction, mobile layout, deep links, persistence, exports and reset. The smoke command repeats the desktop and mobile prefix checks.

To run the same browser suite against the published site from a POSIX shell, use `SETTLEIQ_LIVE=1 npm run test:e2e`. Each test runs in an isolated browser context.

### Deployment

[CI](.github/workflows/ci.yml) runs on pull requests and pushes to main. The [Pages workflow](.github/workflows/deploy.yml) requires passing checks before it packages the contents of `dist/` and deploys through GitHub Actions. Relative asset paths and hash navigation support direct links under the repository subpath.

## Scope and limitations

The calendar covers 11–15 October 2027 at a fixed London offset of UTC+01:00. It cannot infer holidays or deadlines beyond those dates. The scenario implements no market cutoff or regulatory certification.

The evidence assistant uses deterministic templates linked to source fields. No LLM runs. Draft text can be copied manually. There is no facility to send instructions, execute trades or move money.

Use fictional notes only. The audit history is editable and resettable in browser storage. Concurrent tabs can overwrite local changes. A shared audit service, authenticated workflows and a local .NET companion remain outside this release.

## Public context

The [FCA overview of T+1](https://www.fca.org.uk/markets/about-t1-settlement), [FCA discussion of operational readiness](https://www.fca.org.uk/news/blogs/t1-settlement-are-firms-ready-2027) and [Accelerated Settlement Taskforce implementation toolkit](https://acceleratedsettlement.co.uk/tplusoneimplementationtoolkit/) informed the choice of scenario. The fictional workflow makes no assumptions about any institution’s systems.

Created by **Ronit Amar Bhatia** as an independent engineering portfolio project.
