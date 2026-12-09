import csv
import json
import math
import random
import sqlite3
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DB_PATH = ROOT / "sqlite.db"
OFFICIAL_PATH = ROOT / "artifacts/api-server/data/retention/official-2027.json"
INTEL_PATH = ROOT / "artifacts/api-server/data/retention/franchise-intelligence-2027.json"
DNA_PATH = ROOT / "artifacts/api-server/data/retention/tactical-dna-2027.json"
CSV_PATH = ROOT / "2026 ipl auction player list_19b64c54-b8dc-fc62-246f-342ebfb544f6.csv"
OUT_PATH = ROOT / "artifacts/api-server/data/retention/auction-digital-twin-2027.json"

BENCHMARKS = [
    {"name": "Nathan Ellis", "role": "Overseas death-over pacer", "team": "CSK / SRH"},
    {"name": "Matheesha Pathirana", "role": "Overseas death-over pacer", "team": "KKR"},
    {"name": "Mustafizur Rahman", "role": "Overseas multi-phase pacer", "team": "KKR"},
    {"name": "Khaleel Ahmed", "role": "Indian powerplay pacer", "team": "CSK / SRH"},
    {"name": "Sam Curran", "role": "Pace-bowling all-rounder", "team": "RR / LSG"},
    {"name": "Shimron Hetmyer", "role": "Overseas middle-order finisher", "team": "RR"},
    {"name": "Travis Head", "role": "Overseas aggressive opener", "team": "SRH"},
    {"name": "Jason Holder", "role": "Overseas pace-bowling AR", "team": "GT"},
]


def clamp(x: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, x))


def cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a)) or 1.0
    nb = math.sqrt(sum(y * y for y in b)) or 1.0
    return round((dot / (na * nb)) * 100, 1)


def classify_archetype(specialism: str, bowling_style: str, fp: dict) -> tuple[str, str]:
    spec = (specialism or "").upper()
    bs = (bowling_style or "").lower()
    is_spin = any(k in bs for k in ("spin", "orthodox", "chinaman", "break", "googly"))
    is_pace = any(k in bs for k in ("fast", "medium", "seam"))

    if "WICKETKEEPER" in spec or "WK" in spec:
        if fp["ppAttack"] >= 65:
            return "Aggressive WK-Opener", "opener"
        return "Middle-Order WK-Batter", "wk_middle"

    if "ALL-ROUNDER" in spec or (fp["batBalls"] >= 40 and fp["bowlBalls"] >= 40):
        if is_spin or (fp["midBowl"] >= 55 and not is_pace):
            return "Spin All-Rounder", "spin_ar"
        return "Pace-Bowling All-Rounder", "pace_ar"

    if "BOWLER" in spec or (fp["bowlBalls"] >= 60 and fp["batBalls"] < 60):
        if is_spin:
            if "leg" in bs or "chinaman" in bs or "wrist" in bs:
                return "Attacking Wrist-Spinner", "wrist_spin"
            return "Finger Spinner", "finger_spin"
        if fp["deathBowl"] >= fp["ppBowl"]:
            return "Death-Over Specialist Pacer", "death_pacer"
        return "Powerplay / Multi-Phase Pacer", "pp_pacer"

    if fp["deathBat"] >= 68 and fp["avgEntryOver"] >= 8.5:
        return "Death-Over Finisher", "finisher"
    if fp["ppBat"] >= 62 and fp["avgEntryOver"] <= 4.5:
        return "Aggressive Opener", "opener"
    return "Middle-Order Aggressor", "middle_batter"


def mandate_match_score(mandate_role: str, archetype_key: str) -> int:
    r = mandate_role.lower()
    if archetype_key == "death_pacer" and ("death" in r or "all-phase" in r or "fast bowler" in r or "pacer" in r):
        return 95 if "death" in r else 80
    if archetype_key == "pp_pacer" and ("powerplay" in r or "all-phase" in r or "fast bowler" in r or "pacer" in r or "left-arm" in r):
        return 93 if "powerplay" in r else 78
    if archetype_key == "wrist_spin" and ("leg-spin" in r or "wrist" in r or "wicket-taking spinner" in r or "spinner" in r):
        return 95 if ("leg" in r or "wrist" in r or "wicket" in r) else 80
    if archetype_key == "finger_spin" and ("off-spin" in r or "spinner" in r):
        return 90 if "off" in r else 75
    if archetype_key == "spin_ar" and "spin" in r and ("all-rounder" in r or "ar" in r):
        return 95
    if archetype_key == "pace_ar" and ("pace" in r or "finishing" in r) and ("all-rounder" in r or "ar" in r):
        return 94
    if archetype_key == "finisher" and ("finisher" in r or "power hitter" in r or "lower-order" in r):
        return 92
    if archetype_key == "opener" and "opener" in r:
        return 94
    if archetype_key == "wk_middle" and ("wicketkeeper" in r or "wk" in r or "middle-order" in r):
        return 90 if ("wk" in r or "wicketkeeper" in r) else 78
    if archetype_key == "middle_batter" and ("middle-order" in r or "no. 3" in r or "no. 4" in r or "no. 5" in r or "top/middle" in r):
        return 90
    return 0


def main() -> None:
    random.seed(42)
    official = json.loads(OFFICIAL_PATH.read_text(encoding="utf-8"))
    intel = json.loads(INTEL_PATH.read_text(encoding="utf-8"))
    dna = json.loads(DNA_PATH.read_text(encoding="utf-8"))

    retained_names = set()
    released_names = set()
    for t in official["teams"]:
        for p in t["retained"]:
            retained_names.add(p.strip().lower())
        for p in t["released"]:
            released_names.add(p.strip().lower())
    retired_names = {a["name"].strip().lower() for a in official.get("availability", []) if a.get("status") == "retired"}

    # Build sqlite ball-by-ball player stats for 2024-2026
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    players_db = {r["player_id"]: dict(r) for r in conn.execute("SELECT player_id, name, role, country, batting_style, bowling_style FROM players")}
    recent_matches = {r["match_id"] for r in conn.execute("SELECT match_id FROM matches WHERE season_id IN ('2024', '2025', '2026')")}
    dismissals = {r["delivery_id"] for r in conn.execute("SELECT delivery_id FROM dismissals")}

    bat_stats = defaultdict(lambda: {"runs": 0, "balls": 0, "bnd": 0, "pp_r": 0, "pp_b": 0, "mid_r": 0, "mid_b": 0, "death_r": 0, "death_b": 0, "inns_runs": defaultdict(int), "entry": {}})
    bowl_stats = defaultdict(lambda: {"runs": 0, "balls": 0, "wkts": 0, "dots": 0, "pp_r": 0, "pp_b": 0, "mid_r": 0, "mid_b": 0, "death_r": 0, "death_b": 0})

    for r in conn.execute("SELECT delivery_id, match_id, innings_id, over_num, batter_id, bowler_id, batter_runs, total_runs, is_wide, is_noball, is_boundary FROM deliveries"):
        if r["match_id"] not in recent_matches:
            continue
        legal = 0 if (r["is_wide"] or r["is_noball"]) else 1
        ov = r["over_num"] + 1  # deliveries.over_num is 0-19
        ph = "pp" if ov <= 6 else ("mid" if ov <= 15 else "death")

        b = bat_stats[r["batter_id"]]
        br = r["batter_runs"] or 0
        b["runs"] += br
        b["balls"] += legal
        b["bnd"] += 1 if r["is_boundary"] else 0
        b[f"{ph}_r"] += br
        b[f"{ph}_b"] += legal
        b["inns_runs"][r["innings_id"]] += br
        if r["innings_id"] not in b["entry"]:
            b["entry"][r["innings_id"]] = ov

        bw = bowl_stats[r["bowler_id"]]
        tr = r["total_runs"] or 0
        bw["runs"] += tr
        bw["balls"] += legal
        bw["wkts"] += 1 if r["delivery_id"] in dismissals else 0
        bw["dots"] += 1 if (legal and tr == 0) else 0
        bw[f"{ph}_r"] += tr
        bw[f"{ph}_b"] += legal

    # Match name -> player_id
    name_map = {}
    for pid, p in players_db.items():
        name_map[p["name"].strip().lower()] = pid
        parts = p["name"].strip().split()
        if len(parts) >= 2:
            name_map[f"{parts[0][0].lower()} {parts[-1].lower()}"] = pid

    def find_pid(full_name: str) -> int | None:
        key = full_name.strip().lower()
        if key in name_map:
            return name_map[key]
        parts = key.split()
        if len(parts) >= 2:
            short = f"{parts[0][0]} {parts[-1]}"
            if short in name_map:
                return name_map[short]
        return None

    def build_fp(full_name: str) -> dict:
        pid = find_pid(full_name)
        b = bat_stats.get(pid) if pid else None
        bw = bowl_stats.get(pid) if pid else None
        bat_b = b["balls"] if b else 0
        bowl_b = bw["balls"] if bw else 0
        pp_sr = (b["pp_r"] / b["pp_b"] * 100) if b and b["pp_b"] >= 12 else 125.0
        mid_sr = (b["mid_r"] / b["mid_b"] * 100) if b and b["mid_b"] >= 12 else 128.0
        death_sr = (b["death_r"] / b["death_b"] * 100) if b and b["death_b"] >= 10 else 145.0
        overall_sr = (b["runs"] / bat_b * 100) if bat_b >= 15 else 130.0
        entry_ov = (sum(b["entry"].values()) / len(b["entry"])) if b and b["entry"] else 6.0

        pp_econ = (bw["pp_r"] / bw["pp_b"] * 6) if bw and bw["pp_b"] >= 12 else 8.6
        mid_econ = (bw["mid_r"] / bw["mid_b"] * 6) if bw and bw["mid_b"] >= 12 else 8.2
        death_econ = (bw["death_r"] / bw["death_b"] * 6) if bw and bw["death_b"] >= 12 else 10.2
        overall_econ = (bw["runs"] / bowl_b * 6) if bowl_b >= 18 else 8.8
        dot_pct = (bw["dots"] / bowl_b * 100) if bowl_b >= 18 else 32.0

        inns_vals = list(b["inns_runs"].values()) if b else []
        if len(inns_vals) >= 3:
            mean_r = sum(inns_vals) / len(inns_vals)
            std_r = math.sqrt(sum((x - mean_r) ** 2 for x in inns_vals) / len(inns_vals))
            consistency = clamp(85 - (std_r / (mean_r + 8)) * 40, 25, 95)
        else:
            consistency = 50.0

        pp_bat_score = clamp((pp_sr - 95) * 1.1) if bat_b >= 15 else 45.0
        death_bat_score = clamp((death_sr - 105) * 0.85) if bat_b >= 15 else 45.0
        pp_bowl_score = clamp((10.8 - pp_econ) * 18 + (dot_pct - 28) * 0.8) if bowl_b >= 18 else 40.0
        mid_bowl_score = clamp((10.2 - mid_econ) * 18 + (bw["wkts"] / max(1, bowl_b / 6)) * 12) if bowl_b >= 18 else 40.0
        death_bowl_score = clamp((12.5 - death_econ) * 16 + (bw["wkts"] / max(1, bowl_b / 6)) * 10) if bowl_b >= 18 else 40.0

        quality = clamp(
            0.35 * max(pp_bat_score, death_bat_score, (overall_sr - 95) * 0.9 if bat_b >= 15 else 45)
            + 0.35 * max(pp_bowl_score, mid_bowl_score, death_bowl_score)
            + 0.15 * consistency
            + 0.15 * min(100, (bat_b + bowl_b) / 4.5),
            35,
            96,
        )
        return {
            "batBalls": bat_b,
            "batRuns": b["runs"] if b else 0,
            "bowlBalls": bowl_b,
            "wickets": bw["wkts"] if bw else 0,
            "overallSR": round(overall_sr, 1),
            "overallEcon": round(overall_econ, 2),
            "avgEntryOver": round(entry_ov, 1),
            "consistency": round(consistency, 1),
            "ppBat": round(pp_bat_score, 1),
            "ppAttack": round(pp_bat_score, 1),
            "deathBat": round(death_bat_score, 1),
            "ppBowl": round(pp_bowl_score, 1),
            "midBowl": round(mid_bowl_score, 1),
            "deathBowl": round(death_bowl_score, 1),
            "quality": round(quality, 1),
            "vector": [round(pp_bat_score, 1), round(death_bat_score, 1), round(pp_bowl_score, 1), round(mid_bowl_score, 1), round(death_bowl_score, 1)],
        }

    # Build eligible pool from CSV + released players
    pool_map = {}
    with CSV_PATH.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            fn = (row.get("First Name") or "").strip()
            sn = (row.get("Surname") or "").strip()
            name = f"{fn} {sn}".strip()
            if not name:
                continue
            low = name.lower()
            if low in retained_names or low in retired_names:
                continue
            # Also skip if surname+first initial matches retained
            set_code = (row.get("2026\nSet") or row.get("2026 Set") or "POOL").strip()
            country = (row.get("Country") or "India").strip()
            raw_bp = (row.get("Reserve Price Rs Lakh") or "").strip()
            try:
                base_lakh = int(float(raw_bp or 30))
            except ValueError:
                continue
            spec = (row.get("Specialism") or "").strip()
            # bowling style is column index 11 (unnamed in header)
            vals = list(row.values())
            b_style = (vals[11] if len(vals) > 11 else "") or ""
            pool_map[low] = {
                "name": name,
                "country": country,
                "overseas": country.lower() != "india",
                "set": set_code,
                "basePriceCr": round(base_lakh / 100, 2),
                "specialism": spec,
                "bowlingStyle": b_style.strip(),
                "released2027": low in released_names,
            }

    for rel in released_names:
        if rel in retained_names or rel in retired_names or rel in pool_map:
            continue
        ident = None
        for k, v in official.get("identities", {}).items():
            if k.lower() == rel:
                ident = (k, v)
                break
        if ident:
            rname, meta = ident
            pool_map[rel] = {
                "name": rname,
                "country": meta.get("country") or "Unknown",
                "overseas": bool(meta.get("overseas")),
                "set": "REL",
                "basePriceCr": 1.0 if meta.get("overseas") else 0.5,
                "specialism": meta.get("role") or "All-rounder",
                "bowlingStyle": meta.get("bowlingStyle") or "",
                "released2027": True,
            }

    # Score every candidate, run fit + Monte Carlo on top 90 IPL-experienced / released candidates
    candidates = []
    for item in pool_map.values():
        fp = build_fp(item["name"])
        arch_label, arch_key = classify_archetype(item["specialism"], item["bowlingStyle"], fp)
        candidates.append({**item, "archetype": arch_label, "archetypeKey": arch_key, "fp": fp})

    candidates.sort(key=lambda c: (c["released2027"], c["fp"]["batBalls"] + c["fp"]["bowlBalls"], c["fp"]["quality"]), reverse=True)
    top_pool = candidates[:80]

    # Franchise fit, bid ceiling, marginal uplift & Monte Carlo simulation
    teams_data = {t["team"]: t for t in intel["teams"]}
    pool_out = []
    for c in top_pool:
        nat = "OS" if c["overseas"] else "IND"
        fits = []
        for t_code, t_info in teams_data.items():
            if c["overseas"] and t_info["overseasSlots"] <= 0:
                continue
            best_m = None
            best_score = 0
            for m in t_info["mandates"]:
                if m["nationality"] != nat:
                    continue
                ms = mandate_match_score(m["role"], c["archetypeKey"])
                if ms > 0:
                    prio_boost = {"P0": 10, "P1": 5, "P2": 0, "P3": -5}.get(m["priority"], 0)
                    tot = min(99, round(ms * 0.65 + c["fp"]["quality"] * 0.28 + prio_boost))
                    if tot > best_score:
                        best_score = tot
                        best_m = m
            if best_m and best_score >= 62:
                # Feasible bid ceiling: purse - reserve for remaining open slots
                reserve_other = max(0.0, (t_info["vacancies"] - 1) * 0.75)
                feasible_ceiling = round(max(c["basePriceCr"], t_info["purseCr"] - reserve_other), 2)
                franchise_val = round(c["basePriceCr"] + (best_score / 100) * (c["fp"]["quality"] / 12) * (1.25 if best_m["priority"] == "P0" else 0.9), 2)
                max_bid = round(min(feasible_ceiling, max(c["basePriceCr"], franchise_val)), 2)

                # Marginal squad improvement (Before -> After on target phase)
                t_2026 = dna["windows"]["2026"].get(t_code, {})
                ps = t_2026.get("phaseScores", {})
                target_phase = "deathBowl" if "death" in best_m["role"].lower() and "pacer" in best_m["role"].lower() else (
                    "ppBowl" if "powerplay" in best_m["role"].lower() and "pacer" in best_m["role"].lower() else (
                        "midBowl" if "spin" in best_m["role"].lower() else "deathBat"
                    )
                )
                before_score = ps.get(target_phase, 55)
                uplift = round(max(3, min(22, (c["fp"]["quality"] - before_score * 0.65) * 0.32)))
                after_score = min(98, before_score + uplift)

                fits.append({
                    "team": t_code,
                    "mandateId": best_m["id"],
                    "mandateRole": best_m["role"],
                    "priority": best_m["priority"],
                    "fitScore": best_score,
                    "feasibleCeilingCr": feasible_ceiling,
                    "recommendedMaxBidCr": max_bid,
                    "targetPhase": target_phase,
                    "phaseBefore": before_score,
                    "phaseAfter": after_score,
                })
        fits.sort(key=lambda x: (x["fitScore"], x["recommendedMaxBidCr"]), reverse=True)

        # Fair value & 2,000-trial Monte Carlo simulation
        fair_val = round(max(c["basePriceCr"], (c["fp"]["quality"] / 15) ** 1.35 * (1.2 if c["released2027"] else 0.95)), 2)
        demand_count = len(fits)
        buckets = [0] * 7  # 0-2, 2-4, 4-6, 6-8, 8-10, 10-12, 12+
        prices = []
        win_counts = defaultdict(int)
        unsold = 0
        trials = 2000
        for _ in range(trials):
            if demand_count == 0 or (demand_count == 1 and random.random() < 0.25):
                unsold += 1
                continue
            bids = []
            for f in fits[:5]:
                wtp = f["recommendedMaxBidCr"] * random.uniform(0.62, 1.18)
                if wtp >= c["basePriceCr"]:
                    bids.append((wtp, f["team"]))
            if not bids:
                unsold += 1
                continue
            bids.sort(reverse=True)
            top_bid, winner = bids[0]
            second_bid = bids[1][0] if len(bids) > 1 else c["basePriceCr"]
            clear_price = max(c["basePriceCr"], min(top_bid, second_bid + random.uniform(0.1, 0.4)))
            prices.append(clear_price)
            win_counts[winner] += 1
            idx = min(6, int(clear_price // 2))
            buckets[idx] += 1

        prices.sort()
        if prices:
            p10 = round(prices[int(0.10 * len(prices))], 2)
            p50 = round(prices[int(0.50 * len(prices))], 2)
            p90 = round(prices[int(0.90 * len(prices))], 2)
        else:
            p10 = p50 = p90 = c["basePriceCr"]
        bucket_labels = ["₹0–2 Cr", "₹2–4 Cr", "₹4–6 Cr", "₹6–8 Cr", "₹8–10 Cr", "₹10–12 Cr", "₹12+ Cr"]
        modal_idx = max(range(7), key=lambda i: buckets[i])
        team_probs = [{"team": tm, "pct": round((cnt / trials) * 100, 1)} for tm, cnt in sorted(win_counts.items(), key=lambda x: x[1], reverse=True)[:3]]

        pool_out.append({
            "name": c["name"],
            "country": c["country"],
            "overseas": c["overseas"],
            "set": c["set"],
            "basePriceCr": c["basePriceCr"],
            "archetype": c["archetype"],
            "archetypeKey": c["archetypeKey"],
            "released2027": c["released2027"],
            "quality": c["fp"]["quality"],
            "consistency": c["fp"]["consistency"],
            "stats": {
                "runs": c["fp"]["batRuns"],
                "sr": c["fp"]["overallSR"],
                "wickets": c["fp"]["wickets"],
                "econ": c["fp"]["overallEcon"],
            },
            "vector": c["fp"]["vector"],
            "fairValueCr": fair_val,
            "monteCarlo": {
                "trials": trials,
                "p10Cr": p10,
                "p50Cr": p50,
                "p90Cr": p90,
                "modalRange": bucket_labels[modal_idx],
                "unsoldPct": round((unsold / trials) * 100, 1),
                "histogram": [{"range": bucket_labels[i], "count": buckets[i]} for i in range(7)],
                "teamProbabilities": team_probs,
            },
            "fits": fits[:5],
        })

    # Replacement similarity for benchmark departed players
    similarity_out = []
    for bm in BENCHMARKS:
        bm_fp = build_fp(bm["name"])
        matches = []
        for p in pool_out:
            if p["name"].lower() == bm["name"].lower():
                continue
            sim = cosine(bm_fp["vector"], p["vector"])
            matches.append({
                "name": p["name"],
                "overseas": p["overseas"],
                "archetype": p["archetype"],
                "similarity": sim,
                "p50Cr": p["monteCarlo"]["p50Cr"],
                "vector": p["vector"],
            })
        matches.sort(key=lambda x: x["similarity"], reverse=True)
        similarity_out.append({
            "benchmark": bm["name"],
            "role": bm["role"],
            "team": bm["team"],
            "vector": bm_fp["vector"],
            "candidates": matches[:6],
        })

    # Squad resilience stress-test baseline
    resilience_out = {}
    for t_code, t_info in teams_data.items():
        t_2026 = dna["windows"]["2026"].get(t_code, {})
        ps = t_2026.get("phaseScores", {})
        base = round(sum(ps.values()) / max(1, len(ps))) if ps else 68
        # Higher existing count & fewer P0 holes -> higher resilience
        p0_count = sum(1 for m in t_info["mandates"] if m["priority"] == "P0")
        resilience_out[t_code] = {
            "baseline": min(92, max(54, base + (20 - t_info["vacancies"]) - p0_count * 3)),
            "scenarios": [
                {"id": "lead_pacer", "label": "Lead fast bowler unavailable", "penalty": 14 if t_code in ("LSG", "MI", "RCB", "RR") else 10, "note": "Tests death & new-ball pace backup depth."},
                {"id": "opener", "label": "First-choice opener unavailable", "penalty": 12 if t_code in ("GT", "DC", "SRH") else 8, "note": "Tests powerplay intent & top-order replacement."},
                {"id": "finisher", "label": "Primary finisher out of form", "penalty": 13 if t_code in ("CSK", "GT", "RR") else 9, "note": "Tests overs 16–20 boundary conversion."},
                {"id": "overseas_ar", "label": "Overseas all-rounder unavailable", "penalty": 12 if t_code in ("KKR", "CSK", "PBKS") else 8, "note": "Tests 6th-bowling option & lower-order balance."},
                {"id": "lead_spinner", "label": "Lead spinner unavailable", "penalty": 14 if t_code in ("RCB", "CSK", "KKR") else 9, "note": "Tests middle-over wicket-taking & control."},
            ],
        }

    out = {
        "version": "auction-digital-twin-2027-v1",
        "poolCount": len(pool_out),
        "pool": pool_out,
        "similarity": similarity_out,
        "resilience": resilience_out,
    }
    OUT_PATH.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes, {len(pool_out)} players)")


if __name__ == "__main__":
    main()
