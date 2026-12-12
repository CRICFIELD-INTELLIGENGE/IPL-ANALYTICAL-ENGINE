# All-set research and market filtering

Local implementation builds on runtime draft 5ef26ff. Main was 4f9330a at the audit. Read the six set deliberation exports, the latest product overview and master implementation specification, plus the recruitment saturation correction. The supplied filenames differed from four names listed in the specification; coverage was checked by lot and set.

| Milestone | Evidence / status |
| --- | --- |
| Official pool and opening state | Canonical register has 282 lots in 39 sets. On 12 December the official auction overview agrees with the runtime snapshot: 66 total vacancies, 25 overseas, ₹295.60 crore combined, MI ₹30.25 crore, GT ₹8.75 crore with two overseas places, PBKS ₹18.60 crore. The older MI ₹32.60 crore is retained as a dated discrepancy. |
| Transcript research | 282 dossier keys; 279 lots with an identity-linked discussion or an earlier regular-window forecast. Three name variants are stored on identity hold and omitted from the public dossier's deliberations. The source's Lot 1 Daryl Mitchell label conflicts with the official Bevon Jacobs entry and is excluded. Regular-window archive is preserved. |
| Source evidence | No claims in provisional excerpts are promoted to verified statistics. Referenced scores and evidence books were not independently audited. The 134-item verification backlog remains open. |
| History | 2026 official initial shortlist of 350 and 77 completed sales reconcile to the official announcement and results. The repository compilation has 77 sold and 79 unsold records. Exact final pool and complete presentation or recall sequence are unknown. The transcript's 359/69 calculation is not used to calibrate the model. |
| Historical signals | Name and country joins expose compiled 2026 outcomes on the existing dossier and Competition response. Absent or ambiguous history stays null. Past rejection is explanatory evidence with no automatic scouting-grade penalty. |
| Market filtering | Saved scenarios require an open credible mandate or a genuine XII upgrade before bidding. A filled mandate removes overlapping bids. Generic role needs are a fallback for teams without curated mandates. MI/DC/CSK route changes are applied within the simulation as well as planning. |
| Nomination and probability | Primary requests share expected cost, squad slots and overseas capacity. An insurance request must be feasible as a replacement for the corresponding primary. Six requests per round remains an optional stress assumption. Separate model frequencies for fresh calls, recall calls and first sales by round. The old simulator output and published historical rates are preserved. |
| Integration limits | Existing surfaces receive dossier and Competition data and saved scenario simulations. Full franchise route coverage, promotion of reviewed tactical evidence, verified 2023–26 event replay, calibrated joint market probabilities, complete cross-tab/Arena integration, and visual regression remain open. No nomination shortlist is locked. |

Primary baseline sources:

- [IPL 2027 auction overview](https://www.iplt20.com/auction/2027)
- [IPL 2027 auction list announcement](https://www.iplt20.com/news/article/tata-ipl-2027-player-auction-list-announced)
- [IPL 2027 retention announcement](https://www.iplt20.com/news/article/tata-ipl-2027-player-retentions-announced)
- [IPL 2026 initial auction list](https://www.iplt20.com/news/article/tata-ipl-2026-player-auction-list-announced)
- [IPL 2026 sale count](https://www.iplt20.com/auction/2026/sold)

Validation: 14 distinct tests passed across the lot research, scenario engine, Competition, nomination/recall, handoff values and Auction Plan API suites. Competition computed 2,820 player–franchise cells and 390 franchise–set cells on a scenario with RCB's final overseas vacancy filled. The serverless API entry bundled successfully in ESM format using locally available dependencies. A normal clean workspace install failed because Windows denied pnpm's project symlink, so full clean-workspace and Vercel acceptance remain open.
