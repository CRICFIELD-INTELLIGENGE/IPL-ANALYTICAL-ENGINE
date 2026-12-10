import json
import sqlite3
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DB_PATH = ROOT / "sqlite.db"
OFFICIAL_PATH = ROOT / "artifacts/api-server/data/retention/official-2027.json"
OUT_PATH = ROOT / "artifacts/api-server/data/retention/tactical-dna-2027.json"

TEAM_ID_MAP = {
    1: "SRH",
    2: "RCB",
    4: "MI",
    6: "KKR",
    7: "PBKS",
    8: "DC",
    9: "CSK",
    10: "RR",
    11: "DC",
    12: "PBKS",
    13: "LSG",
    14: "GT",
    15: "RCB",
}
FRANCHISES = ["CSK", "MI", "RCB", "KKR", "SRH", "RR", "DC", "GT", "LSG", "PBKS"]
# One window per Tactical Intelligence season preset (season-scope.tsx); custom ranges use the nearest one.
WINDOWS = {
    "2008_2026": None,
    "2022_2026": ("2022", "2023", "2024", "2025", "2026"),
    "2024_2026": ("2024", "2025", "2026"),
    "2025_2026": ("2025", "2026"),
    "2026": ("2026",),
    "2025": ("2025",),
    "2024": ("2024",),
}


# over_num is 1-20 here: the deliveries table stores 0-19 and the query adds 1.
def phase_of(over_num: int) -> str:
    if over_num <= 6:
        return "pp"
    if over_num <= 15:
        return "mid"
    return "death"


def percentile_map(values: dict[str, float], higher_is_better: bool = True) -> dict[str, int]:
    if not values:
        return {}
    sorted_vals = sorted(values.values(), reverse=not higher_is_better)
    n = len(sorted_vals)
    out = {}
    for k, v in values.items():
        if n == 1:
            out[k] = 50
            continue
        # rank = how many sides this one is at least as good as (lower is better for economy)
        rank = sum(1 for x in sorted_vals if (x <= v if higher_is_better else x >= v)) - 1
        out[k] = round(25 + (rank / (n - 1)) * 70)
    return out


def main() -> None:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row

    players = {r["player_id"]: r["name"] for r in conn.execute("SELECT player_id, name FROM players")}
    venues = {r["venue_id"]: r["name"] for r in conn.execute("SELECT venue_id, name FROM venues")}
    matches = {}
    for r in conn.execute("SELECT match_id, season_id, date, venue_id, team1_id, team2_id, winner_id FROM matches"):
        t1 = TEAM_ID_MAP.get(r["team1_id"])
        t2 = TEAM_ID_MAP.get(r["team2_id"])
        w = TEAM_ID_MAP.get(r["winner_id"])
        matches[r["match_id"]] = {"season": r["season_id"], "date": r["date"], "venue": venues.get(r["venue_id"], "Unknown"), "t1": t1, "t2": t2, "winner": w}

    innings = {}
    for r in conn.execute("SELECT innings_id, match_id, innings_number, batting_team_id, bowling_team_id, runs, wickets FROM innings"):
        bat = TEAM_ID_MAP.get(r["batting_team_id"])
        bowl = TEAM_ID_MAP.get(r["bowling_team_id"])
        if bat and bowl:
            innings[r["innings_id"]] = {
                "match_id": r["match_id"],
                "num": r["innings_number"],
                "bat": bat,
                "bowl": bowl,
                "runs": r["runs"],
                "wickets": r["wickets"],
            }

    dismissal_by_deliv = set(
        r["delivery_id"] for r in conn.execute("SELECT delivery_id FROM dismissals")
    )

    # Aggregate window stats
    win_stats = {
        w: {
            f: {
                "matches": set(),
                "wins": set(),
                "bat_inns": set(),
                "chase_inns": set(),
                "chase_wins": set(),
                "defend_inns": set(),
                "defend_wins": set(),
                "first_inns_runs": [],
                "pp_collapse_runs": defaultdict(int),
                "pp_collapse_balls": defaultdict(int),
                "pp_wickets": defaultdict(int),
                "bat_phase": {p: {"runs": 0, "balls": 0, "wkts": 0, "bnd": 0, "dots": 0, "ones": 0, "twos": 0, "fours": 0, "sixes": 0} for p in ("pp", "mid", "death")},
                "bowl_phase": {p: {"runs": 0, "balls": 0, "wkts": 0, "bnd": 0, "dots": 0} for p in ("pp", "mid", "death")},
                "bowl_over_runs": [0] * 20,
                "bowl_over_balls": [0] * 20,
                "bowl_over_bnds": [0] * 20,
                "bowl_inns_over_runs": defaultdict(int),
            }
            for f in FRANCHISES
        }
        for w in WINDOWS
    }

    # Match timeline for 2026
    match_2026 = defaultdict(lambda: defaultdict(lambda: {"bat_pp_r": 0, "bat_pp_b": 0, "bat_death_r": 0, "bat_death_b": 0, "bowl_pp_r": 0, "bowl_pp_b": 0, "bowl_death_r": 0, "bowl_death_b": 0}))

    # Counterstrategy & deployment across all 3 windows (2008_2026, 2025_2026, 2026)
    pair_bat = {w: defaultdict(lambda: defaultdict(lambda: {"runs": 0, "balls": 0, "bnd": 0, "wkts": 0})) for w in WINDOWS}
    inns_over_bowler = {w: defaultdict(dict) for w in WINDOWS}
    inns_over_runs = {w: defaultdict(lambda: {"runs": 0, "balls": 0, "bnd": 0, "wkts": 0}) for w in WINDOWS}

    # Player deployment (2008_2026, 2025_2026 & 2026)
    bat_deploy = {w: defaultdict(lambda: defaultdict(lambda: {"runs": 0, "balls": 0, "bnd": 0, "dots": 0, "inns": set(), "entry_overs": [], "pp_balls": 0, "pp_runs": 0, "mid_balls": 0, "mid_runs": 0, "death_balls": 0, "death_runs": 0})) for w in WINDOWS}
    bowl_deploy = {w: defaultdict(lambda: defaultdict(lambda: {"runs": 0, "balls": 0, "wkts": 0, "bnd": 0, "dots": 0, "inns": set(), "first_overs": {}, "over_balls": [0] * 20, "pp_balls": 0, "pp_runs": 0, "mid_balls": 0, "mid_runs": 0, "death_balls": 0, "death_runs": 0})) for w in WINDOWS}

    cur = conn.execute(
        "SELECT delivery_id, match_id, innings_id, over_num + 1 AS over_num, batter_id, non_striker_id, bowler_id, batter_runs, total_runs, is_wide, is_noball, is_boundary, is_dot_ball "
        "FROM deliveries ORDER BY match_id, innings_id, delivery_seq"
    )
    for r in cur:
        inn = innings.get(r["innings_id"])
        m = matches.get(r["match_id"])
        if not inn or not m:
            continue
        season = m["season"]
        bat_team = inn["bat"]
        bowl_team = inn["bowl"]
        legal = 0 if (r["is_wide"] or r["is_noball"]) else 1
        ph = phase_of(r["over_num"])
        is_wkt = 1 if r["delivery_id"] in dismissal_by_deliv else 0
        tot_runs = r["total_runs"] or 0
        bat_runs = r["batter_runs"] or 0
        is_bnd = 1 if r["is_boundary"] else 0
        is_dot = 1 if (legal and tot_runs == 0) else 0

        for w, allowed in WINDOWS.items():
            if allowed and season not in allowed:
                continue
            bs = win_stats[w][bat_team]
            ws = win_stats[w][bowl_team]
            bs["matches"].add(r["match_id"])
            ws["matches"].add(r["match_id"])
            if m["winner"] == bat_team:
                bs["wins"].add(r["match_id"])
            if m["winner"] == bowl_team:
                ws["wins"].add(r["match_id"])
            bs["bat_inns"].add(r["innings_id"])
            if inn["num"] == 1:
                bs["defend_inns"].add(r["innings_id"])
                if m["winner"] == bat_team:
                    bs["defend_wins"].add(r["innings_id"])
            elif inn["num"] == 2:
                bs["chase_inns"].add(r["innings_id"])
                if m["winner"] == bat_team:
                    bs["chase_wins"].add(r["innings_id"])

            bp = bs["bat_phase"][ph]
            bp["runs"] += tot_runs
            bp["balls"] += legal
            bp["wkts"] += is_wkt
            bp["bnd"] += is_bnd
            bp["dots"] += is_dot
            if legal:
                if bat_runs == 1:
                    bp["ones"] += 1
                elif bat_runs in (2, 3):
                    bp["twos"] += 1
                elif bat_runs == 4:
                    bp["fours"] += 1
                elif bat_runs >= 6:
                    bp["sixes"] += 1

            wp = ws["bowl_phase"][ph]
            wp["runs"] += tot_runs
            wp["balls"] += legal
            wp["wkts"] += is_wkt
            wp["bnd"] += is_bnd
            wp["dots"] += is_dot
            if 1 <= r["over_num"] <= 20:
                ws["bowl_over_runs"][r["over_num"] - 1] += tot_runs
                ws["bowl_over_balls"][r["over_num"] - 1] += legal
                ws["bowl_over_bnds"][r["over_num"] - 1] += is_bnd
                ws["bowl_inns_over_runs"][(r["innings_id"], r["over_num"])] += tot_runs

            if ph == "pp" and is_wkt:
                bs["pp_wickets"][r["innings_id"]] += 1
            if ph != "pp":
                bs["pp_collapse_runs"][r["innings_id"]] += tot_runs
                bs["pp_collapse_balls"][r["innings_id"]] += legal

        if season == "2026":
            if ph in ("pp", "death"):
                match_2026[bat_team][r["match_id"]][f"bat_{ph}_r"] += tot_runs
                match_2026[bat_team][r["match_id"]][f"bat_{ph}_b"] += legal
                match_2026[bowl_team][r["match_id"]][f"bowl_{ph}_r"] += tot_runs
                match_2026[bowl_team][r["match_id"]][f"bowl_{ph}_b"] += legal

        for w, season_filter in WINDOWS.items():
            if season_filter is not None and season not in season_filter:
                continue
            p1, p2 = sorted([r["batter_id"], r["non_striker_id"] or r["batter_id"]])
            pb = pair_bat[w][bat_team][(p1, p2)]
            pb["runs"] += tot_runs
            pb["balls"] += legal
            pb["bnd"] += is_bnd
            pb["wkts"] += is_wkt
            inns_over_bowler[w][r["innings_id"]][r["over_num"]] = r["bowler_id"]
            iov = inns_over_runs[w][(bowl_team, r["innings_id"], r["over_num"])]
            iov["runs"] += tot_runs
            iov["balls"] += legal
            iov["bnd"] += is_bnd
            iov["wkts"] += is_wkt

            b_rec = bat_deploy[w][bat_team][r["batter_id"]]
            if r["innings_id"] not in b_rec["inns"]:
                b_rec["inns"].add(r["innings_id"])
                b_rec["entry_overs"].append(r["over_num"])
            b_rec["runs"] += bat_runs
            b_rec["balls"] += legal
            b_rec["bnd"] += is_bnd
            b_rec["dots"] += (1 if (legal and bat_runs == 0) else 0)
            b_rec[f"{ph}_balls"] += legal
            b_rec[f"{ph}_runs"] += bat_runs

            bw_rec = bowl_deploy[w][bowl_team][r["bowler_id"]]
            bw_rec["inns"].add(r["innings_id"])
            if r["innings_id"] not in bw_rec["first_overs"]:
                bw_rec["first_overs"][r["innings_id"]] = r["over_num"]
            bw_rec["runs"] += tot_runs
            bw_rec["balls"] += legal
            bw_rec["wkts"] += is_wkt
            bw_rec["bnd"] += is_bnd
            bw_rec["dots"] += is_dot
            if 1 <= r["over_num"] <= 20:
                bw_rec["over_balls"][r["over_num"] - 1] += legal
            bw_rec[f"{ph}_balls"] += legal
            bw_rec[f"{ph}_runs"] += tot_runs

    for inn in innings.values():
        m = matches.get(inn["match_id"])
        if not m or inn["num"] != 1:
            continue
        for w, allowed in WINDOWS.items():
            if allowed and m["season"] not in allowed:
                continue
            win_stats[w][inn["bat"]]["first_inns_runs"].append(inn["runs"])

    # Compute window outputs
    windows_out = {}
    for w in WINDOWS:
        raw_metrics = {}
        for f in FRANCHISES:
            s = win_stats[w][f]
            if not s["matches"]:
                continue
            def rr(d): return round((d["runs"] / d["balls"]) * 6, 2) if d["balls"] else 0.0
            def bnd_pct(d): return round((d["bnd"] / d["balls"]) * 100, 1) if d["balls"] else 0.0
            def dot_pct(d): return round((d["dots"] / d["balls"]) * 100, 1) if d["balls"] else 0.0

            collapse_inns = [iid for iid, wkts in s["pp_wickets"].items() if wkts >= 2]
            c_runs = sum(s["pp_collapse_runs"][iid] for iid in collapse_inns)
            c_balls = sum(s["pp_collapse_balls"][iid] for iid in collapse_inns)
            collapse_rr = round((c_runs / c_balls) * 6, 2) if c_balls else 0.0

            raw_metrics[f] = {
                "matches": len(s["matches"]),
                "wins": len(s["wins"]),
                "winPct": round((len(s["wins"]) / len(s["matches"])) * 100, 1) if s["matches"] else 0.0,
                "avgFirstInns": round(sum(s["first_inns_runs"]) / len(s["first_inns_runs"]), 1) if s["first_inns_runs"] else 0.0,
                "chaseWinPct": round((len(s["chase_wins"]) / len(s["chase_inns"])) * 100, 1) if s["chase_inns"] else 0.0,
                "defendWinPct": round((len(s["defend_wins"]) / len(s["defend_inns"])) * 100, 1) if s["defend_inns"] else 0.0,
                "collapseRR": collapse_rr,
                "bat": {
                    p: {
                        "rr": rr(s["bat_phase"][p]),
                        "bndPct": bnd_pct(s["bat_phase"][p]),
                        "dotPct": dot_pct(s["bat_phase"][p]),
                        "wkts": s["bat_phase"][p]["wkts"],
                        "singlesPct": round((s["bat_phase"][p]["ones"] / s["bat_phase"][p]["balls"]) * 100, 1) if s["bat_phase"][p]["balls"] else 0.0,
                        "twosThreesPct": round((s["bat_phase"][p]["twos"] / s["bat_phase"][p]["balls"]) * 100, 1) if s["bat_phase"][p]["balls"] else 0.0,
                        "foursPct": round((s["bat_phase"][p]["fours"] / s["bat_phase"][p]["balls"]) * 100, 1) if s["bat_phase"][p]["balls"] else 0.0,
                        "sixesPct": round((s["bat_phase"][p]["sixes"] / s["bat_phase"][p]["balls"]) * 100, 1) if s["bat_phase"][p]["balls"] else 0.0,
                        "ballsPerBnd": round(s["bat_phase"][p]["balls"] / s["bat_phase"][p]["bnd"], 1) if s["bat_phase"][p]["bnd"] else 0.0,
                    }
                    for p in ("pp", "mid", "death")
                },
                "bowl": {
                    p: {"econ": rr(s["bowl_phase"][p]), "bndPct": bnd_pct(s["bowl_phase"][p]), "dotPct": dot_pct(s["bowl_phase"][p]), "wkts": s["bowl_phase"][p]["wkts"]}
                    for p in ("pp", "mid", "death")
                },
                "bowlOverEcon": [
                    round((s["bowl_over_runs"][i] / s["bowl_over_balls"][i]) * 6, 2) if s["bowl_over_balls"][i] else 0.0
                    for i in range(20)
                ],
                "bowlDamage": {
                    "totalOvers": len(s["bowl_inns_over_runs"]),
                    "pct10Plus": round((sum(1 for v in s["bowl_inns_over_runs"].values() if v >= 10) / max(1, len(s["bowl_inns_over_runs"]))) * 100, 1),
                    "pct15Plus": round((sum(1 for v in s["bowl_inns_over_runs"].values() if v >= 15) / max(1, len(s["bowl_inns_over_runs"]))) * 100, 1),
                    "bndsPerOver": round(sum(s["bowl_over_bnds"]) / max(1, len(s["bowl_inns_over_runs"])), 2),
                },
            }

        # Percentiles across active franchises in this window
        p_bat_pp = percentile_map({f: m["bat"]["pp"]["rr"] for f, m in raw_metrics.items()}, True)
        p_bat_mid = percentile_map({f: m["bat"]["mid"]["rr"] for f, m in raw_metrics.items()}, True)
        p_bat_death = percentile_map({f: m["bat"]["death"]["rr"] for f, m in raw_metrics.items()}, True)
        p_bowl_pp = percentile_map({f: m["bowl"]["pp"]["econ"] for f, m in raw_metrics.items()}, False)
        p_bowl_mid = percentile_map({f: m["bowl"]["mid"]["econ"] for f, m in raw_metrics.items()}, False)
        p_bowl_death = percentile_map({f: m["bowl"]["death"]["econ"] for f, m in raw_metrics.items()}, False)
        p_collapse = percentile_map({f: m["collapseRR"] for f, m in raw_metrics.items()}, True)
        p_chase = percentile_map({f: m["chaseWinPct"] for f, m in raw_metrics.items()}, True)
        p_defend = percentile_map({f: m["defendWinPct"] for f, m in raw_metrics.items()}, True)
        p_first = percentile_map({f: m["avgFirstInns"] for f, m in raw_metrics.items()}, True)

        teams_w = {}
        for f, m in raw_metrics.items():
            phase_scores = {
                "ppBat": p_bat_pp[f], "midBat": p_bat_mid[f], "deathBat": p_bat_death[f],
                "ppBowl": p_bowl_pp[f], "midBowl": p_bowl_mid[f], "deathBowl": p_bowl_death[f],
            }
            weakest = min(phase_scores.items(), key=lambda x: x[1])[0]
            strongest = max(phase_scores.items(), key=lambda x: x[1])[0]
            labels = {
                "ppBat": "Powerplay batting", "midBat": "Middle-over batting", "deathBat": "Death-over batting",
                "ppBowl": "Powerplay bowling", "midBowl": "Middle-over bowling", "deathBowl": "Death-over bowling",
            }
            teams_w[f] = {
                **m,
                "phaseScores": phase_scores,
                "scorecard": [
                    {"dimension": "Powerplay Batting", "score": p_bat_pp[f], "raw": f"{m['bat']['pp']['rr']} RR"},
                    {"dimension": "Middle Batting", "score": p_bat_mid[f], "raw": f"{m['bat']['mid']['rr']} RR"},
                    {"dimension": "Death Batting", "score": p_bat_death[f], "raw": f"{m['bat']['death']['rr']} RR"},
                    {"dimension": "Collapse Recovery", "score": p_collapse[f], "raw": f"{m['collapseRR']} RR"},
                    {"dimension": "Setting Totals", "score": p_first[f], "raw": f"{m['avgFirstInns']} avg"},
                    {"dimension": "Chasing Efficiency", "score": p_chase[f], "raw": f"{m['chaseWinPct']}% win"},
                    {"dimension": "Powerplay Bowling", "score": p_bowl_pp[f], "raw": f"{m['bowl']['pp']['econ']} econ"},
                    {"dimension": "Middle Bowling", "score": p_bowl_mid[f], "raw": f"{m['bowl']['mid']['econ']} econ"},
                    {"dimension": "Death Bowling", "score": p_bowl_death[f], "raw": f"{m['bowl']['death']['econ']} econ"},
                    {"dimension": "Defending Totals", "score": p_defend[f], "raw": f"{m['defendWinPct']}% win"},
                ],
                "diagnosis": f"Strongest phase: {labels[strongest]} ({phase_scores[strongest]}/100). Primary vulnerability: {labels[weakest]} ({phase_scores[weakest]}/100).",
            }
        windows_out[w] = teams_w

    # Player deployment for 2025_2026 & 2026
    deployment_out = {}
    for w in WINDOWS:
        deployment_out[w] = {}
        for f in FRANCHISES:
            batters = []
            for pid, d in bat_deploy[w][f].items():
                if d["balls"] < 15:
                    continue
                batters.append({
                    "name": players.get(pid, str(pid)),
                    "innings": len(d["inns"]),
                    "runs": d["runs"],
                    "balls": d["balls"],
                    "sr": round((d["runs"] / d["balls"]) * 100, 1),
                    "avgEntryOver": round(sum(d["entry_overs"]) / len(d["entry_overs"]), 1),
                    "ppSR": round((d["pp_runs"] / d["pp_balls"]) * 100, 1) if d["pp_balls"] >= 6 else None,
                    "midSR": round((d["mid_runs"] / d["mid_balls"]) * 100, 1) if d["mid_balls"] >= 6 else None,
                    "deathSR": round((d["death_runs"] / d["death_balls"]) * 100, 1) if d["death_balls"] >= 6 else None,
                    "bndPct": round((d["bnd"] / d["balls"]) * 100, 1),
                })
            batters.sort(key=lambda x: x["runs"], reverse=True)

            bowlers = []
            for pid, d in bowl_deploy[w][f].items():
                if d["balls"] < 18:
                    continue
                first_ovs = list(d["first_overs"].values())
                bowlers.append({
                    "name": players.get(pid, str(pid)),
                    "innings": len(d["inns"]),
                    "overs": round(d["balls"] / 6, 1),
                    "wickets": d["wkts"],
                    "econ": round((d["runs"] / d["balls"]) * 6, 2),
                    "avgFirstOver": round(sum(first_ovs) / len(first_ovs), 1) if first_ovs else None,
                    "ppOvers": round(d["pp_balls"] / 6, 1),
                    "midOvers": round(d["mid_balls"] / 6, 1),
                    "deathOvers": round(d["death_balls"] / 6, 1),
                    "overHeatmap": [round(b / 6, 1) for b in d["over_balls"]],
                })
            bowlers.sort(key=lambda x: x["overs"], reverse=True)
            deployment_out[w][f] = {"batters": batters[:10], "bowlers": bowlers[:10]}

    # Departure impact from official-2027.json vs 2025-2026 workload
    official = json.loads(OFFICIAL_PATH.read_text(encoding="utf-8"))
    name_to_pid = {v.lower(): k for k, v in players.items()}
    departure_impact = {}
    for t_obj in official["teams"]:
        f = t_obj["team"]
        tot_pp = sum(d["pp_balls"] for d in bowl_deploy["2025_2026"][f].values()) or 1
        tot_mid = sum(d["mid_balls"] for d in bowl_deploy["2025_2026"][f].values()) or 1
        tot_death = sum(d["death_balls"] for d in bowl_deploy["2025_2026"][f].values()) or 1
        tot_runs = sum(d["runs"] for d in bat_deploy["2025_2026"][f].values()) or 1
        impacts = []
        for rel in t_obj["released"]:
            pid = name_to_pid.get(rel.lower())
            if not pid:
                # try last-name match in team's 2025-2026 pool
                last = rel.split()[-1].lower()
                for cpid in set(bat_deploy["2025_2026"][f]) | set(bowl_deploy["2025_2026"][f]):
                    if last in players.get(cpid, "").lower():
                        pid = cpid
                        break
            if not pid:
                continue
            b_d = bat_deploy["2025_2026"][f].get(pid)
            bw_d = bowl_deploy["2025_2026"][f].get(pid)
            pp_pct = round((bw_d["pp_balls"] / tot_pp) * 100, 1) if bw_d else 0.0
            mid_pct = round((bw_d["mid_balls"] / tot_mid) * 100, 1) if bw_d else 0.0
            death_pct = round((bw_d["death_balls"] / tot_death) * 100, 1) if bw_d else 0.0
            bat_pct = round((b_d["runs"] / tot_runs) * 100, 1) if b_d else 0.0
            if pp_pct + mid_pct + death_pct + bat_pct >= 3.0:
                impacts.append({
                    "player": rel,
                    "batRunSharePct": bat_pct,
                    "ppBowlSharePct": pp_pct,
                    "midBowlSharePct": mid_pct,
                    "deathBowlSharePct": death_pct,
                })
        impacts.sort(key=lambda x: x["deathBowlSharePct"] + x["ppBowlSharePct"] + x["batRunSharePct"], reverse=True)
        departure_impact[f] = impacts[:6]

    # Match timeline 2026 output
    timeline_2026 = {}
    for f in FRANCHISES:
        rows = []
        for mid, md in match_2026[f].items():
            m = matches[mid]
            opp = m["t2"] if m["t1"] == f else m["t1"]
            won = m["winner"] == f
            pp_bat = round((md["bat_pp_r"] / md["bat_pp_b"]) * 6, 1) if md["bat_pp_b"] else 0.0
            death_bat = round((md["bat_death_r"] / md["bat_death_b"]) * 6, 1) if md["bat_death_b"] else 0.0
            pp_bowl = round((md["bowl_pp_r"] / md["bowl_pp_b"]) * 6, 1) if md["bowl_pp_b"] else 0.0
            death_bowl = round((md["bowl_death_r"] / md["bowl_death_b"]) * 6, 1) if md["bowl_death_b"] else 0.0
            if not won:
                driver = "Death bowling leakage" if death_bowl >= 11.0 else ("Powerplay batting stall" if pp_bat < 7.8 else ("New-ball bowling lapse" if pp_bowl >= 9.5 else "Middle-overs deficit"))
            else:
                driver = "Death batting surge" if death_bat >= 11.5 else ("Powerplay batting blitz" if pp_bat >= 9.8 else ("Death bowling control" if death_bowl <= 9.0 else "All-phase execution"))
            rows.append({
                "matchId": mid,
                "date": m["date"],
                "opponent": opp,
                "venue": m["venue"],
                "won": won,
                "ppBatRR": pp_bat,
                "deathBatRR": death_bat,
                "ppBowlEcon": pp_bowl,
                "deathBowlEcon": death_bowl,
                "diagnosis": driver,
            })
        rows.sort(key=lambda x: x["date"])
        timeline_2026[f] = rows

    # Counterstrategy per window: top batting partnerships + bowling combination pairs (BCEI) + opposition matrix
    counterstrategy_by_window = {w: {} for w in WINDOWS}
    for w in WINDOWS:
        bowl_pair_stats = defaultdict(lambda: defaultdict(lambda: {"runs": 0, "balls": 0, "bnd": 0, "wkts": 0, "overs": 0}))
        for (bowl_team, iid, ov), stats_ov in inns_over_runs[w].items():
            b_cur = inns_over_bowler[w][iid].get(ov)
            b_prev = inns_over_bowler[w][iid].get(ov - 1)
            if b_cur and b_prev and b_cur != b_prev:
                bp_key = tuple(sorted([b_cur, b_prev]))
                bp = bowl_pair_stats[bowl_team][bp_key]
                bp["runs"] += stats_ov["runs"]
                bp["balls"] += stats_ov["balls"]
                bp["bnd"] += stats_ov["bnd"]
                bp["wkts"] += stats_ov["wkts"]
                bp["overs"] += 1

        w_scores = windows_out.get(w, {})
        single = len(WINDOWS[w] or ()) == 1  # one-season windows get the smaller sample minimums
        min_pair_balls = 18 if single else 30
        min_bowl_balls = 24 if single else 36
        for f in FRANCHISES:
            top_partners = []
            for (p1, p2), d in pair_bat[w][f].items():
                if d["balls"] < min_pair_balls or p1 == p2:
                    continue
                rr_val = round((d["runs"] / d["balls"]) * 6, 2)
                bnd_val = round((d["bnd"] / d["balls"]) * 100, 1)
                top_partners.append({
                    "pair": f"{players.get(p1, p1)} & {players.get(p2, p2)}",
                    "runs": d["runs"],
                    "balls": d["balls"],
                    "rr": rr_val,
                    "bndPct": bnd_val,
                    "wkts": d["wkts"],
                })
            top_partners.sort(key=lambda x: x["runs"], reverse=True)

            top_bowl_pairs = []
            for (b1, b2), d in bowl_pair_stats[f].items():
                if d["balls"] < min_bowl_balls:
                    continue
                econ = round((d["runs"] / d["balls"]) * 6, 2)
                bnd_val = round((d["bnd"] / d["balls"]) * 100, 1)
                bcei = max(20, min(98, round((11.5 - econ) * 14 + d["wkts"] * 3.5 + (25 - bnd_val) * 0.8)))
                top_bowl_pairs.append({
                    "pair": f"{players.get(b1, b1)} + {players.get(b2, b2)}",
                    "overs": round(d["balls"] / 6, 1),
                    "econ": econ,
                    "wickets": d["wkts"],
                    "bndPct": bnd_val,
                    "bcei": bcei,
                })
            top_bowl_pairs.sort(key=lambda x: x["bcei"], reverse=True)

            opp_matrix = []
            my_ps = w_scores.get(f, {}).get("phaseScores", {})
            for opp in FRANCHISES:
                if opp == f:
                    continue
                ops = w_scores.get(opp, {}).get("phaseScores", {})
                pp_edge = (my_ps.get("ppBat", 50) - ops.get("ppBowl", 50))
                death_edge = (my_ps.get("deathBowl", 50) - ops.get("deathBat", 50))
                risk = "High" if min(pp_edge, death_edge) <= -20 else ("Medium" if min(pp_edge, death_edge) <= 5 else "Low")
                bat_focus = "Powerplay new-ball attack" if ops.get("ppBowl", 50) >= 65 else "Middle-over spin control"
                bowl_focus = "Death overs (16–20)" if ops.get("deathBat", 50) >= 65 else "Powerplay containment"
                opp_matrix.append({
                    "opponent": opp,
                    "batMatchup": bat_focus,
                    "bowlMatchup": bowl_focus,
                    "risk": risk,
                })

            counterstrategy_by_window[w][f] = {
                "partnerships": top_partners[:6],
                "bowlingPairs": top_bowl_pairs[:6],
                "oppositionMatrix": opp_matrix,
            }
    counterstrategy_out = counterstrategy_by_window["2025_2026"]

    # Franchise Brain Map (10-team observed identity & era metrics)
    BRAIN_PROFILES = {
        "CSK": ("Continuity & Role Clarity", "Prioritizes experienced role specialists, spin depth, and defined tactical slots.", "Do established veterans receive longer runs than uncapped prospects?"),
        "MI": ("Talent Development & Elite Core", "Builds around an elite Indian core while scouting high-upside uncapped specialists.", "How often do uncapped acquisitions become multi-cycle starters?"),
        "RCB": ("Star Power & Explosive Batting", "High-ceiling top-order firepower balanced by targeted pace and wrist-spin cover.", "Has auction spend shifted from marquee batting toward bowling balance?"),
        "KKR": ("Matchup-Driven All-Round Cricket", "Leans on multi-skilled all-rounders, mystery spin, and flexible batting orders.", "How strongly does two-way versatility drive XI selection?"),
        "SRH": ("Aggressive Batting Identity", "Maximizes powerplay intent and boundary dominance while protecting death pace.", "Does recruitment increasingly favor immediate strike-rate impact?"),
        "RR": ("Youth & Talent Identification", "Invests early in young Indian batters and high-leverage pace/spin pairings.", "Do U23 acquisitions receive higher responsibility than league average?"),
        "DC": ("Indian Core & Tactical Flexibility", "Anchors the middle order with Indian batters to unlock overseas bowling options.", "How does DC allocate overseas slots between opening and death bowling?"),
        "GT": ("Structured Batting & Bowling Balance", "Favors a settled top three, specialist strike bowlers, and complementary finishers.", "Does GT prioritize role complementarity over redundant star power?"),
        "LSG": ("Overseas Power & Indian Resources", "Concentrates overseas slots in top-order power while building domestic pace depth.", "How does overseas batting concentration affect bowling resilience?"),
        "PBKS": ("Coaching-Led Squad Evolution", "Adapts squad composition around aggressive Indian batting and overseas pace ARs.", "Did recruitment patterns shift significantly across coaching eras?"),
    }
    brain_map_out = {}
    for t_obj in official["teams"]:
        f = t_obj["team"]
        retained_n = len(t_obj["retained"])
        released_n = len(t_obj["released"])
        retention_rate = round((retained_n / max(1, retained_n + released_n)) * 100, 1)
        w_all = windows_out.get("2008_2026", {}).get(f, {})
        w_rec = windows_out.get("2025_2026", {}).get(f, {})
        title, summary, question = BRAIN_PROFILES.get(f, ("Balanced", "", ""))
        brain_map_out[f] = {
            "archetype": title,
            "summary": summary,
            "researchQuestion": question,
            "retentionRatePct": retention_rate,
            "allTimeWinPct": w_all.get("winPct", 0),
            "recentWinPct": w_rec.get("winPct", 0),
            "ppAggressionRecent": w_rec.get("bat", {}).get("pp", {}).get("rr", 0),
            "ppAggressionAllTime": w_all.get("bat", {}).get("pp", {}).get("rr", 0),
            "deathBowlRecent": w_rec.get("bowl", {}).get("death", {}).get("econ", 0),
            "deathBowlAllTime": w_all.get("bowl", {}).get("death", {}).get("econ", 0),
        }

    out = {
        "version": "tactical-dna-2027-v3",
        "sourceDb": "sqlite.db (2007/08–2026 ball-by-ball)",
        "windows": windows_out,
        "deployment": deployment_out,
        "departureImpact": departure_impact,
        "matchTimeline2026": timeline_2026,
        "counterstrategy": counterstrategy_out,
        "counterstrategyByWindow": counterstrategy_by_window,
        "brainMap": brain_map_out,
    }
    OUT_PATH.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
