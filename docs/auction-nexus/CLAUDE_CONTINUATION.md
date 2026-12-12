# Continue CricField Auction Nexus

Act as CricField's principal software architect, senior cricket recruitment intelligence engineer and QA lead. Continue the implementation in this repository. Preserve the live Auction Nexus UI, typography, navigation, layout and visual identity. Reuse the existing services, routes and components.

## Load project context

1. Read the root [AGENTS.md](../../AGENTS.md), the [execution checklist](EXECUTION_CHECKLIST.md), and the [validation report](VALIDATION_REPORT.md). Check current Git refs and pull request status before relying on recorded branch names or commit IDs.
2. Read the complete [Sets 1–12 master handoff](HANDOFF_12_9.md), the [39-set implementation prompt](sources/12-master-implementation-prompt.txt) and the [product brief](sources/11-product-and-architecture-brief.txt). The [source archive](sources/README.md) contains the original handoff and full set discussions. Read the relevant discussion before changing a player forecast, trigger or departmental route. Preserve the chronological revisions.
3. Read the [requirements matrix](REQUIREMENTS_MATRIX.md), [decision ledger](DECISION_LEDGER.md), [implementation status](IMPLEMENTATION_STATUS.md), [market research checkpoint](MARKET_RESEARCH_2026-12-12.md), and [evidence review](EVIDENCE_REVIEW.md). Use the structured [regular-window archive](regular-window-12.9.json), [reference scenarios](reference-branch-12.9.json), and [retrospective verification ledger](RETROSPECTIVE_VERIFICATION_LEDGER.csv).

## Continue in checklist order

- Resume at Task 4. Tasks 1–3 passed their focused checks. Full workspace and release checks remain open as recorded in the validation report.
- For Task 4, reconcile the 87 official lot forecasts, 1,360 team observations, 31 recovered sequences, and 24 bidder distributions against their source pages. Preserve the original forecast timeline and keep unknown values nullable. Check which fields the existing auction-plan, Competition, Nexus and dossier endpoints already expose before extending them.
- For the franchise strategy tasks, implement routes only when the owner discussions document the conditions. Keep MI, DC and CSK's existing explicit triggers and extend the remaining teams incrementally. Test acquisitions, misses, fallback allocations, role saturation, and Indian/overseas XI alternatives. Keep nomination, recall, bid and sale probabilities separate.
- Keep Sets 13–39 open to incremental evidence and scenario review. Their detailed discussions contain candidate hypotheses. They do not authorize a finalized shortlist. The 134 retrospective match-level reviews remain open separately from the completed lot-level evidence dispositions.

## Guardrails and delivery

- Preserve original forecast history and distinguish official facts, owner judgments, market estimates, model output and hypothetical purchases. Hypothetical branches must never write actual auction transactions. Unknown evidence, prices and probabilities stay unknown.
- Validate purse, squad size, overseas capacity, eligibility and player uniqueness. Add regression tests for missed targets, overpaying, bargains, exhausted overseas slots and repeated recalls. Avoid introducing a global scoring formula in place of documented cricket decisions.
- Work in small phases on a development branch. Review each change against the source, run relevant tests and the available type, lint, build and regression checks, record exactly what passed or remains blocked, and commit each phase separately. Update the checklist, decisions, traceability and validation records as you go.
- Treat merge and production release as acceptance gates. Verify the branch checks, preview and existing UI before requesting or executing integration. Keep any remaining gaps visible, including historical event coverage, cross-surface integration and visual regression.
