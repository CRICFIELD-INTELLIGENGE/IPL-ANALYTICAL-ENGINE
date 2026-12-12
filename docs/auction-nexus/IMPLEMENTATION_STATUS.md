# Implementation status

Audit baseline: 6eca11d7f1258ef2f8cbefc8f4d0018869caf8f1. Local checkout at 45be3e2 was older; audit used the GitHub tree at the pinned baseline. See the [requirements matrix](REQUIREMENTS_MATRIX.md).

Phase 1 static audit complete. Next integrate the recovered regular-window ledger without altering market priors. Then extend the canonical reducer, route selection and timing services. Review the acceptance scenarios before wiring existing API payloads. Release acceptance is open.

Phase 2 source ingestion: 87 complete regular-lot reference assessments, 1,360 team/metric observations, 31 sparse revision sequences and 24 distributions captured. Missing team cells remain null by absence. Raw source pages retain all narrative and disputed claims. No market or live state consumes these forecasts yet.

Phase 3: opt-in simulator round policy supports fresh-only and mixed rounds, per-team caps, request union, repeat unsold calls and traceable round history. Existing presentation-mode defaults stay in place pending acceptance. The branch has no finalized lists or changes to actual state.

Phase 4: the existing team response adds provisional fresh-versus-recall comparison by current open mandate. The recorder preserves 40 franchise routes, 10 aggregate states, 33 hypothetical acquisitions and 27 unknown hammers separately. Remaining work: wire these routes into the optimizer, apply conditional forecast changes in branch context, prove R4 via viable XII, handle per-round probability evolution, and run all §31 acceptance checks. Static and scenario views still need cross-tab verification.

## Runtime integration branch

Set 1–12 checkpoint centers now feed the market and planner. Existing model sale rates and price bounds are kept distinct from subjective forecast data. Competition explanations include documented team bid estimates and confirmed missed-target branches. The team planner and Live Room apply MI/DC/CSK event triggers. Saved scenarios use configurable fresh and mixed nomination stress-test rounds. R4 requires an eligible structural candidate selected by the XII solver. New code is on a development branch pending integration acceptance. Remaining work includes executable conditions for all franchise routes, exhaustive conditional forecasts, a post-set nomination research queue, and full cross-surface validation. Seven focused Node tests passed. No later-set shortlists finalized.
## December 12 market intelligence checkpoint

See [MARKET_RESEARCH_2026-12-12.md](MARKET_RESEARCH_2026-12-12.md) for the all-set research source index, official baseline reconciliation, existing API integration, and remaining milestones. The local development branch extends draft PR #81. No release is implied by this checkpoint.

Tasks 1–3 passed focused acceptance. Resume at Task 4 in the [execution checklist](EXECUTION_CHECKLIST.md). The [Claude continuation prompt](CLAUDE_CONTINUATION.md) references the full supplied discussion archive and records the remaining research, test and release gates.
