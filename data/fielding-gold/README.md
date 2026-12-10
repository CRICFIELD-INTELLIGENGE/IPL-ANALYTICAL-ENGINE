# Fielding gold set (v1, 10 Dec 2026)

A hand-labelled sample of IPL ball-by-ball commentary used to measure how accurate the warehouse's fielding incidents are, season by season.

- `sample-v1.jsonl`: 815 balls, 2008–2026, drawn by `scripts/fielding-gold-sample.ts` (seeded, so re-running gives the same sample).
  - **strong** (20 per season): the commentary uses chance or error words (drop, chance, misfield, overthrow, fluff, shell, palmed, ...).
  - **weak** (15 per season): any other fielding word (dive, throw, keeper, catch, ...).
  - **other** (150 pooled): no fielding words at all.
- `labels-draft.txt`: one code per ball. N none, D dropped catch, R missed run-out, S missed stumping, M misfield/fumble, O overthrow, K keeper error. Lines are `startIndex:codes`.
- `disagreements.md`: the 69 balls where the hand label and the rules disagree. **Spot-check these first.**
- Score with `CRICFIELD_DB_PATH=... node scripts/fielding-gold-score.ts`.

## Who labelled it

Claude drafted every label from the commentary text alone, without seeing the rule output. It has not yet been checked by a person. Borderline calls were:
- "should have dived" lapses counted as misfields;
- half-chances the commentary calls a chance counted as drops;
- boundary catches with a foot on the rope counted as drops.

## Results against the v1.1 rules (warehouse rebuilt 10 Dec 2026)

| Group | Sampled | Est. errors in population | Rules flagged | Recall | Precision |
|---|---|---|---|---|---|
| 2008–12 | 208 | 1,890 | 1,311 | 59% | 85% |
| 2013–17 | 213 | 3,105 | 1,625 | 41% | 79% |
| 2018–21 | 177 | 1,812 | 785 | 40% | 92% |
| 2022–26 | 217 | 2,403 | 1,568 | 64% | 98% |
| **All** | 815 | **9,210** | 5,289 | **51%** | **88%** |
| Dropped catches only | 96 | 2,911 | 2,192 | 51% | 68% |

How to read it:
- **The rules find about half of real fielding errors.** Nine in ten of the errors they do flag are real.
- **The estimated true rate is about 3.5 errors per 100 balls.** That matches the 3.6–3.8 a published hand register (Boundary Lab, SRH 2025–26) counted, against the 1.9 the rules give.
- **None of the 150 balls without fielding words was an error.** A keyword prefilter is therefore safe for a model-based classifier.
- **The biggest misses:**
  - drops described in plain verbs ("dives, and drops it", "shells", "fluffs a chance");
  - missed run-outs (11 of 21 missed);
  - keeper fumbles labelled as misfields.
- **Error bars are wide.** The weak stratum is large and only 15 balls per season were drawn from it, so era figures can move ±15 points. Treat per-season numbers as unreliable until the sample grows.

## Data checks done (step 3)

- 2016's low drop count (67) is a vocabulary gap, not missing data: commentary coverage is 100%, and its drops read "dives, and drops it", "shells a return catch", "fluffs".
- Franchise history: renamed franchises have separate team ids (RCB 2 to 15, Delhi 8 to 11, Punjab 7 to 12, Pune 19/3). The fielding route joins them through `FRANCHISE_LINEAGE`, and Season Impact by franchise name. Deccan Chargers (id 16, code DC) is kept apart from Delhi Capitals.
- Super overs: 20 fielding events sit in super-over innings (innings 3+). Season Impact excludes them; check whether the team-season aggregates do.
- The Match Review tab is hard-coded to 2026 (`routes/fielding.ts`) and uses a single team id.
- The rule class `inaccurate_throw` is scored as a misfield.

## Model classifier (Groq, step 2)

`scripts/fielding-llm-classify.ts` labels balls with the same codes, using the API's existing `GROQ_API_KEY`. Scored on this gold set, weighted to whole seasons:

| Method | Recall | Precision | Est. errors flagged (true ≈ 9,239) |
|---|---|---|---|
| Rules (v1.1) | 51% | 89% | 5,289 |
| gpt-oss-120b alone | 86% | 50% | 15,892 |
| **Both gpt-oss-20b and -120b agree** | **82%** | **72%** | 10,536 |
| Rules, plus balls where both models agree | 85% | 71% | 11,024 |

The warehouse builder uses the last row: rule incidents stay, and balls both models call errors are added (`source_ref = 'commentary_llm'`). The prompt was tightened once after seeing gold-set errors ("drops it short" is the bowler), so these numbers are slightly optimistic. Re-label a fresh sample before trusting them fully.

### Running it over 2008–2026 (81,476 balls with fielding words)

Groq's free tier allows 1,000 requests a day and 8,000 tokens a minute per model, so a full pass takes about a day and a half. Both models can run at once. Runs resume from their cache files (`data/fielding-llm-<model>.jsonl`), so re-run the same command if one stops:

```
CRICFIELD_DB_PATH=<sqlite.db> GROQ_MODEL=openai/gpt-oss-120b node --env-file=<env/api.env> scripts/fielding-llm-classify.ts all
CRICFIELD_DB_PATH=<sqlite.db> GROQ_MODEL=openai/gpt-oss-20b  node --env-file=<env/api.env> scripts/fielding-llm-classify.ts all
```

When both files cover every ball, rebuild the warehouse (`scripts/build-fielding-warehouse.ts`), regenerate the Season Impact snapshot, then back up and upload to Supabase.
