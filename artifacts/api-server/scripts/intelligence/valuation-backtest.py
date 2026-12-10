"""IPL auction price model: old (published blend) vs revised, scored out of time. Writes the revised 2027 prices.

    python scripts/intelligence/valuation-backtest.py <work dir> <sqlite.db> <registry.json> <out dir>

Work dir = the intelligence feature store (auction-train.csv, auction-score.csv, features.json from
`intelligence:features`). Every fold for season T trains on seasons before T only. No random splits.

Revised model, declared before it was run (one variant, no tuning on the holdout):
  1. Identity repair. Sale rows filed under a squad-name id (sq:) move to the Cricsheet id (cs:) only when the name
     core matches AND that Cricsheet player batted or bowled for the buying franchise in that IPL season. Name alone
     never merges. The previous-price features are then recomputed from the merged history.
  2. Time-decayed anchor: log(previous price) - 0.25 * (seasons since that price - 1).
  3. The reserve price as a feature: it is on the published list before every auction, 2027 included.
  4. Player profile (international / IPL-established / comeback / emerging / domestic veteran) as features, from
     pre-auction facts only.
Adoption gate (declared in advance): on the 2024-2026 holdout the revised model must have a lower MAE AND a median
absolute error no worse than the old one, with 80% interval coverage between 0.75 and 0.88. Otherwise the old model
stays and this file only reports.
"""
import json
import re
import sqlite3
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
import train as T  # noqa: E402  (reuses the published model, metrics and conformal bands)

WORK, DB, REG, OUT = (Path(a) for a in sys.argv[1:5])
SELECT, HOLDOUT = T.PRICE_SELECT, T.PRICE_HOLDOUT
GATE = {"maeLower": True, "medianNoWorse": True, "coverage": (0.75, 0.88)}
TEAM_CODE = {"Sunrisers Hyderabad": "SRH", "Royal Challengers Bangalore": "RCB", "Royal Challengers Bengaluru": "RCB", "Mumbai Indians": "MI", "Kolkata Knight Riders": "KKR",
             "Kings XI Punjab": "PBKS", "Punjab Kings": "PBKS", "Delhi Daredevils": "DC", "Delhi Capitals": "DC", "Chennai Super Kings": "CSK", "Rajasthan Royals": "RR",
             "Lucknow Super Giants": "LSG", "Gujarat Titans": "GT"}


def core(name):
    toks = [t for t in re.sub(r"[^a-z ]", " ", str(name).lower()).split() if len(t) > 1]
    return " ".join(toks)


def team_seasons(db):
    """{cricsheet id: {(season, franchise code)}} from IPL innings the player batted or bowled in."""
    c = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    q = """select distinct p.cricsheet_id, m.season_id, t.name from deliveries d join innings i on i.innings_id = d.innings_id
           join matches m on m.match_id = d.match_id join teams t on t.team_id = i.batting_team_id join players p on p.player_id = d.batter_id
           union select distinct p.cricsheet_id, m.season_id, t.name from deliveries d join innings i on i.innings_id = d.innings_id
           join matches m on m.match_id = d.match_id join teams t on t.team_id = i.bowling_team_id join players p on p.player_id = d.bowler_id"""
    out = {}
    for cid, season, team in c.execute(q):
        code = TEAM_CODE.get(team)
        if code and str(season).isdigit():
            out.setdefault("cs:" + cid, set()).add((int(season), code))
    return out


def repair(train, score, played):
    """Move corroborated sq: rows to their cs: id; returns the frames and the merge log."""
    cs_core = {}
    for df in (train, score):
        for cid, name in df[df.canonicalId.str.startswith("cs:")][["canonicalId", "player"]].drop_duplicates().itertuples(index=False):
            cs_core.setdefault(core(name), set()).add(cid)
    merges = {}
    for r in train[train.canonicalId.str.startswith("sq:")].itertuples():
        cands = [c for c in cs_core.get(core(r.player), ()) if (r.season, r.team) in played.get(c, ())]
        if len(cands) == 1:
            merges.setdefault(r.canonicalId, set()).add(cands[0])
    merges = {k: next(iter(v)) for k, v in merges.items() if len(v) == 1}
    log = [{"from": k, "to": v} for k, v in sorted(merges.items())]
    train, score = train.copy(), score.copy()
    train["canonicalId"] = train.canonicalId.replace(merges)
    # Previous price from the merged sale history (sales only; a retention contract already in the score row is kept
    # when it is more recent than any sale).
    hist = train.sort_values("season").groupby("canonicalId")[["season", "lakh"]].apply(lambda g: list(zip(g.season, g.lakh))).to_dict()

    def prior(cid, season, own_lakh, own_gap):
        sales = [(s, l) for s, l in hist.get(cid, []) if s < season]
        best = max(sales) if sales else None
        if own_lakh == own_lakh and own_gap == own_gap and (best is None or season - own_gap > best[0]):
            best = (season - own_gap, own_lakh)
        return (np.nan, np.nan, 0) if best is None else (best[1], season - best[0], 1)

    for df in (train,):
        vals = [prior(r.canonicalId, r.season, np.nan, np.nan) for r in df.itertuples()]
        df[["priorLakh", "priorGap", "hasPrior"]] = pd.DataFrame(vals, index=df.index)
    # 2027 rows: a merged squad-name row's contract (e.g. a retention) belongs to the Cricsheet player.
    sq_rows = score[score.canonicalId.isin(merges)].set_index("canonicalId")
    vals = []
    for r in score.itertuples():
        own_l, own_g = r.priorLakh, r.priorGap
        for sq, cs in merges.items():
            if cs == r.canonicalId and sq in sq_rows.index:
                o = sq_rows.loc[sq]
                if o.priorLakh == o.priorLakh and (own_g != own_g or o.priorGap < own_g):
                    own_l, own_g = o.priorLakh, o.priorGap
        vals.append(prior(r.canonicalId, r.season, own_l, own_g))
    score[["priorLakh", "priorGap", "hasPrior"]] = pd.DataFrame(vals, index=score.index)
    score = score[~score.canonicalId.isin(merges)]
    return train, score, log


PROFILES = ["comeback", "international", "ipl-established", "emerging", "domestic-veteran"]


def profile(df):
    career, last2, age = df.matchesCareer.fillna(0), df.matchesLast2.fillna(0), df.age
    return np.select([(career >= 20) & (last2 == 0), df.overseas == 1, career >= 30, (career < 10) & ~(age > 24)], PROFILES[:4], PROFILES[4])


def add_revised(df):
    df = df.copy()
    df["role"] = np.select([df.isKeeper == 1, df.isAllRounder == 1, df.isBowler == 1], ["wicketkeeper", "all-rounder", "bowler"], "batter")
    df["anchorDecayed"] = np.log(df.priorLakh) - 0.25 * (df.priorGap - 1)
    df["profile"] = profile(df)
    for p in PROFILES:
        df["prof_" + p] = (df.profile == p).astype(float)
    return df


def metrics_by(frame, key):
    return [{key: k, **T.price_metrics(g)} for k, g in frame.groupby(key)] if len(frame) else []


def coverage(folds):
    hit = tot = 0
    by = []
    for t in [2021, 2022, 2023, 2024, 2025, 2026]:
        table = T.conformal(folds[folds.season < t])
        g = folds[folds.season == t]
        lo = g.pred + g.pred.map(lambda p: table[T.band_of(float(np.exp(p)))][0])
        hi = g.pred + g.pred.map(lambda p: table[T.band_of(float(np.exp(p)))][1])
        ok = (np.log(g.lakh) >= lo) & (np.log(g.lakh) <= hi)
        hit += int(ok.sum()); tot += len(g)
        by.append({"season": t, "coverage": round(float(ok.mean()), 3), "n": int(len(g))})
    hold = [b for b in by if b["season"] in HOLDOUT]
    return {"nominal": 0.8, "allSeasons": round(hit / tot, 3), "holdout": round(sum(b["coverage"] * b["n"] for b in hold) / sum(b["n"] for b in hold), 3), "bySeason": by}


def score_model(df, cols, name):
    folds = T.price_folds(df, cols, SELECT + HOLDOUT)
    folds["pred"] = folds["blend"]
    folds = folds.merge(df[["season", "canonicalId", "lakh", "baseLakh", "profile"]].drop_duplicates(["season", "canonicalId", "lakh"]), on=["season", "canonicalId", "lakh"], how="left")
    hold = folds[folds.season.isin(HOLDOUT)].copy()
    hold["band"] = pd.cut(hold.lakh, [0, 100, 500, 1e9], right=False, labels=["under ₹1 Cr", "₹1–5 Cr", "over ₹5 Cr"]).astype(str)
    return folds, {
        "model": name, "holdout": T.price_metrics(hold), "byBand": metrics_by(hold, "band"), "byProfile": metrics_by(hold, "profile"),
        "bySeason": metrics_by(hold, "season"), "interval": coverage(folds),
        "reserveAsGuess": T.price_metrics(hold.assign(pred=np.log(hold.baseLakh))) if hold.baseLakh.notna().all() else None,
    }


def main():
    meta = json.loads((WORK / "features.json").read_text(encoding="utf-8"))
    cols = meta["auction"]
    train0 = pd.read_csv(WORK / "auction-train.csv")
    score0 = pd.read_csv(WORK / "auction-score.csv")
    played = team_seasons(DB)
    train1, score1, merges = repair(train0, score0, played)

    old_df = add_revised(train0)  # profile column for reporting only; the old model does not see it
    _, old = score_model(old_df, cols, "old: published blend")
    rev_cols = cols + ["anchorDecayed", "baseLakh"] + ["prof_" + p for p in PROFILES]
    rev_df = add_revised(train1)
    rev_folds, rev = score_model(rev_df, rev_cols, "revised: identity repair + decayed anchor + reserve + profile")
    # Ablation for the report only (never used to choose): what each part does on its own.
    abl = {}
    for label, frame, cc in [("identity repair only", add_revised(train1), cols), ("+ decayed anchor", add_revised(train1), cols + ["anchorDecayed"]),
                             ("+ reserve", add_revised(train1), cols + ["anchorDecayed", "baseLakh"])]:
        abl[label] = score_model(frame, cc, label)[1]["holdout"]

    o, r = old["holdout"], rev["holdout"]
    lo_c, hi_c = GATE["coverage"]
    passed = r["maeCr"] < o["maeCr"] and r["medianAeCr"] <= o["medianAeCr"] and lo_c <= rev["interval"]["holdout"] <= hi_c
    result = {"gate": {**GATE, "passed": bool(passed)}, "merges": merges, "old": old, "revised": rev, "ablation": abl}

    # 2027 prices from the revised model, trained on every sale up to 2026. Written whatever the gate says; the
    # build reads them only when result.gate.passed is true.
    reg = json.loads(REG.read_text(encoding="utf-8"))
    reserve = {p["identity"]["canonicalId"]: p["reservePriceLakh"] for p in reg["players"] if p["identity"].get("canonicalId")}
    score = add_revised(score1.assign(baseLakh=score1.canonicalId.map(reserve)))
    score = score[score.baseLakh.notna()]
    x, y = T.design(rev_df, rev_cols), np.log(rev_df.lakh)
    ridge, gbdt = T.blend_fit(x, y)
    predict = lambda z: 0.5 * ridge.predict(z) + 0.5 * gbdt.predict(z)  # noqa: E731
    xs = T.design(score, rev_cols)
    base = predict(xs)
    table = T.conformal(rev_folds)
    groups = {**T.GROUPS, "Previous price": T.GROUPS["Previous price"] + ["anchorDecayed"], "Reserve price": ["baseLakh"], "Player profile": ["prof_" + p for p in PROFILES]}
    med = x.median()
    effects = {}
    for g, keys in groups.items():
        alt = xs.copy()
        k = [c for c in keys if c in alt]
        alt[k] = med[k].values
        effects[g] = base - predict(alt)
    players = {}
    for i, row in enumerate(score.itertuples()):
        lo, hi = table[T.band_of(float(np.exp(base[i])))]
        f = sorted(({"label": g, "percent": round(float(np.expm1(e[i]) * 100))} for g, e in effects.items()), key=lambda d: -abs(d["percent"]))[:4]
        players[row.canonicalId] = {"lakh": round(float(np.exp(base[i])), 1), "low": round(float(np.exp(base[i] + lo)), 1), "high": round(float(np.exp(base[i] + hi)), 1),
                                    "profile": row.profile, "anchor": None if row.priorLakh != row.priorLakh else {"lakh": float(row.priorLakh), "seasonsAgo": int(row.priorGap)}, "factors": f}
    OUT.mkdir(parents=True, exist_ok=True)
    # Model priors for replaying the 2026 auction: the published model as it stood before that auction (trained on
    # sales up to 2025), scored on the whole 2026 pool, sold and unsold alike (sold-train.csv), so a prior's existence
    # says nothing about the outcome. Its 80% band comes from out-of-time residuals before 2026.
    pool = pd.read_csv(WORK / "sold-train.csv")
    pre = train0[train0.season < 2026]
    r26, g26 = T.blend_fit(T.design(pre, cols), np.log(pre.lakh))
    p26 = 0.5 * r26.predict(T.design(pool, cols)) + 0.5 * g26.predict(T.design(pool, cols))
    old_folds = T.price_folds(add_revised(train0), cols, SELECT + [2024, 2025]).assign(pred=lambda d: d.blend)
    t26 = T.conformal(old_folds)
    priors26 = {row.player: {"median": round(float(np.exp(p26[i])), 1), "sigma": round(max(0.25, (t26[T.band_of(float(np.exp(p26[i])))][1] - t26[T.band_of(float(np.exp(p26[i])))][0]) / 2.56), 3)}
                for i, row in enumerate(pool.itertuples())}
    (OUT / "replay-2026-model-priors.json").write_text(json.dumps({"note": "Published price model trained on sales to 2025, scored on the 2026 pool (sold and unsold).", "players": priors26}, ensure_ascii=False), encoding="utf-8")
    (OUT / "valuation-backtest.json").write_text(json.dumps(result, indent=1, ensure_ascii=False, default=float), encoding="utf-8")
    (OUT / "valuation-model.json").write_text(json.dumps({"gatePassed": bool(passed), "trainedThrough": int(rev_df.season.max()), "players": players}, ensure_ascii=False, default=float), encoding="utf-8")
    print(json.dumps({"gate": result["gate"], "merges": len(merges), "old": o, "revised": r, "oldInterval": old["interval"]["holdout"], "revisedInterval": rev["interval"]["holdout"], "ablation": abl, "priced2027": len(players)}, indent=1, ensure_ascii=False, default=float))


if __name__ == "__main__":
    main()
