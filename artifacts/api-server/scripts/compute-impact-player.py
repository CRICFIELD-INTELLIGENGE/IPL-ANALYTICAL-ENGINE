import json
import os
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
ZIP_PATH = Path(os.environ.get("CRICSHEET_IPL_ZIP") or ROOT / "lib/cricket-data/global/raw/cricsheet/archives/ipl_json/20261103T181030Z_46ff2f5e.zip")
INTEL_PATH = ROOT / "artifacts/api-server/data/retention/franchise-intelligence-2027.json"
OUT_PATH = ROOT / "artifacts/api-server/data/retention/impact-player-2027.json"

TEAM_ABBR = {
    "Chennai Super Kings": "CSK",
    "Mumbai Indians": "MI",
    "Royal Challengers Bengaluru": "RCB",
    "Royal Challengers Bangalore": "RCB",
    "Kolkata Knight Riders": "KKR",
    "Sunrisers Hyderabad": "SRH",
    "Rajasthan Royals": "RR",
    "Delhi Capitals": "DC",
    "Gujarat Titans": "GT",
    "Lucknow Super Giants": "LSG",
    "Punjab Kings": "PBKS",
    "Kings XI Punjab": "PBKS",
}
FRANCHISES = ["CSK", "MI", "RCB", "KKR", "SRH", "RR", "DC", "GT", "LSG", "PBKS"]
IMPACT_SEASONS = ["2023", "2024", "2025", "2026"]


def build(docs, seasons, intel_by_team):
    team_matches = defaultdict(int)
    team_wins_with_sub = defaultdict(int)
    team_subs_used = defaultdict(int)
    team_bat_imp = defaultdict(int)
    team_bowl_imp = defaultdict(int)
    team_bat_first_sub = defaultdict(int)
    team_bowl_first_sub = defaultdict(int)
    team_sub_in = defaultdict(Counter)
    team_sub_out = defaultdict(Counter)
    team_timing = {f: [0] * 20 for f in FRANCHISES}
    team_timeline = defaultdict(list)
    player_ip_stats = defaultdict(lambda: defaultdict(lambda: {"matches": 0, "runs": 0, "balls": 0, "wickets": 0, "bowl_runs": 0, "bowl_balls": 0}))

    for d in docs:
        info = d.get("info", {})
        season = str(info.get("season", ""))
        date_str = (info.get("dates") or [""])[0]
        venue = info.get("venue", "")
        winner = TEAM_ABBR.get(info.get("outcome", {}).get("winner", ""), "")
        teams_raw = [TEAM_ABBR.get(t, t) for t in info.get("teams", [])]

        if season in seasons:
            for t in teams_raw:
                if t in FRANCHISES:
                    team_matches[t] += 1

        match_sub_teams = set()
        match_ip_players = {}  # player -> team

        # First pass: collect real replacement events & innings totals
        for idx, inn in enumerate(d.get("innings", []), 1):
            bat_team = TEAM_ABBR.get(inn.get("team", ""), "")
            inn_runs = 0
            for o in inn.get("overs", []):
                ov_num = o.get("over", 0) + 1
                ph = "pp" if ov_num <= 6 else ("mid" if ov_num <= 15 else "death")
                for deliv in o.get("deliveries", []):
                    runs_tot = deliv.get("runs", {}).get("total", 0)
                    runs_bat = deliv.get("runs", {}).get("batter", 0)
                    extras = deliv.get("extras", {})
                    legal = 0 if ("wides" in extras or "noballs" in extras) else 1
                    is_bnd = 1 if runs_bat in (4, 6) else 0
                    is_wkt = len(deliv.get("wickets", []))
                    inn_runs += runs_tot

                    for rep in ([] if season not in seasons else deliv.get("replacements", {}).get("match", [])):
                        if rep.get("reason") != "impact_player":
                            continue
                        rteam = TEAM_ABBR.get(rep.get("team", ""), "")
                        if rteam not in FRANCHISES:
                            continue
                        in_p = rep.get("in", "")
                        out_p = rep.get("out", "")
                        direction = "Batting Impact" if rteam == bat_team else "Bowling Impact"
                        team_subs_used[rteam] += 1
                        if direction == "Batting Impact":
                            team_bat_imp[rteam] += 1
                        else:
                            team_bowl_imp[rteam] += 1
                        if idx == 1:
                            team_bat_first_sub[rteam] += 1 if rteam == bat_team else 0
                        else:
                            team_bowl_first_sub[rteam] += 1 if rteam != bat_team else 0

                        team_sub_in[rteam][in_p] += 1
                        team_sub_out[rteam][out_p] += 1
                        if 1 <= ov_num <= 20:
                            team_timing[rteam][ov_num - 1] += 1
                        match_sub_teams.add(rteam)
                        match_ip_players[in_p] = rteam
                        opp = [t for t in teams_raw if t != rteam]
                        team_timeline[rteam].append({
                            "date": date_str,
                            "season": season,
                            "opponent": opp[0] if opp else "",
                            "venue": venue,
                            "won": winner == rteam,
                            "innings": idx,
                            "over": ov_num,
                            "inPlayer": in_p,
                            "outPlayer": out_p,
                            "direction": direction,
                        })


        for t in match_sub_teams:
            if winner == t:
                team_wins_with_sub[t] += 1

        # Second pass: accumulate Impact Player batting/bowling stats for players who entered as IP in this match
        if match_ip_players:
            for p, t in match_ip_players.items():
                player_ip_stats[t][p]["matches"] += 1
            for inn in d.get("innings", []):
                for o in inn.get("overs", []):
                    for deliv in o.get("deliveries", []):
                        b = deliv.get("batter", "")
                        bw = deliv.get("bowler", "")
                        extras = deliv.get("extras", {})
                        legal = 0 if ("wides" in extras or "noballs" in extras) else 1
                        if b in match_ip_players:
                            st = player_ip_stats[match_ip_players[b]][b]
                            st["runs"] += deliv.get("runs", {}).get("batter", 0)
                            st["balls"] += legal
                        if bw in match_ip_players:
                            st = player_ip_stats[match_ip_players[bw]][bw]
                            st["bowl_runs"] += deliv.get("runs", {}).get("total", 0)
                            st["bowl_balls"] += legal
                            st["wickets"] += len(deliv.get("wickets", []))

    teams_out = {}
    league_rows = []
    for f in FRANCHISES:
        m_cnt = team_matches[f]
        subs = team_subs_used[f]
        bat_i = team_bat_imp[f]
        bowl_i = team_bowl_imp[f]
        tot_i = max(1, bat_i + bowl_i)
        win_pct = round((team_wins_with_sub[f] / max(1, subs)) * 100, 1)

        rankings = []
        for p, st in player_ip_stats[f].items():
            sr = round((st["runs"] / st["balls"]) * 100, 1) if st["balls"] >= 6 else None
            econ = round((st["bowl_runs"] / st["bowl_balls"]) * 6, 2) if st["bowl_balls"] >= 6 else None
            ipv = round(((sr - 135) * 0.15 if sr else 0) + ((8.6 - econ) * 2.5 if econ else 0) + st["wickets"] * 1.2, 1)
            rankings.append({
                "player": p,
                "ipMatches": st["matches"],
                "runs": st["runs"],
                "sr": sr,
                "wickets": st["wickets"],
                "econ": econ,
                "ipv": ipv,
            })
        rankings.sort(key=lambda x: x["ipv"], reverse=True)

        timeline = sorted(team_timeline[f], key=lambda x: x["date"], reverse=True)
        t_intel = intel_by_team.get(f, {})
        xi = t_intel.get("preferredXI", [])
        os_in_xi = sum(1 for x in xi if not x.get("vacant") and x.get("overseas"))
        imp_opts = t_intel.get("impactOptions", [])

        teams_out[f] = {
            "matches2023_2026": m_cnt,
            "subsUsed": subs,
            "battingImpacts": bat_i,
            "bowlingImpacts": bowl_i,
            "batImpactPct": round((bat_i / tot_i) * 100),
            "bowlImpactPct": round((bowl_i / tot_i) * 100),
            "winPctWithSub": win_pct,
            "topSubIn": [{"player": p, "count": c} for p, c in team_sub_in[f].most_common(5)],
            "topSubOut": [{"player": p, "count": c} for p, c in team_sub_out[f].most_common(5)],
            "timingHeatmap": team_timing[f],
            "rankings": rankings[:10],
            "timeline": timeline[:15],
            "playbook2027": {
                "osInStartingXI": os_in_xi,
                "osImpactAllowed": os_in_xi < 4,
                "primaryOption": imp_opts[0] if imp_opts else None,
                "secondaryOption": imp_opts[1] if len(imp_opts) > 1 else None,
                "allOptions": imp_opts,
            },
        }
        league_rows.append({
            "team": f,
            "subsUsed": subs,
            "matches": m_cnt,
            "batImpactPct": round((bat_i / tot_i) * 100),
            "bowlImpactPct": round((bowl_i / tot_i) * 100),
            "winPct": win_pct,
            "flexScore": min(99, round(50 + (subs / max(1, m_cnt)) * 25 + (win_pct - 45) * 0.4)),
        })
    league_rows.sort(key=lambda x: x["flexScore"], reverse=True)
    return {"teams": teams_out, "leagueComparison": league_rows}


def main():
    z = zipfile.ZipFile(ZIP_PATH)
    docs = [json.loads(z.read(n)) for n in z.namelist() if n.endswith(".json")]

    era = {
        "2018_2022": {"inns": 0, "runs": 0, "balls": 0, "wkts": 0, "bnds": 0, "pp_r": 0, "pp_b": 0, "mid_r": 0, "mid_b": 0, "death_r": 0, "death_b": 0, "two_hundred": 0, "first_inns_tot": 0, "first_inns_n": 0},
        "2023_2026": {"inns": 0, "runs": 0, "balls": 0, "wkts": 0, "bnds": 0, "pp_r": 0, "pp_b": 0, "mid_r": 0, "mid_b": 0, "death_r": 0, "death_b": 0, "two_hundred": 0, "first_inns_tot": 0, "first_inns_n": 0},
    }

    for d in docs:
        season = str(d.get("info", {}).get("season", ""))
        era_key = "2018_2022" if season in ("2018", "2019", "2020", "2020/21", "2021", "2022") else ("2023_2026" if season in IMPACT_SEASONS else None)
        if not era_key:
            continue
        e = era[era_key]
        for idx, inn in enumerate(d.get("innings", []), 1):
            inn_runs = 0
            for o in inn.get("overs", []):
                ov_num = o.get("over", 0) + 1
                ph = "pp" if ov_num <= 6 else ("mid" if ov_num <= 15 else "death")
                for deliv in o.get("deliveries", []):
                    runs_tot = deliv.get("runs", {}).get("total", 0)
                    extras = deliv.get("extras", {})
                    legal = 0 if ("wides" in extras or "noballs" in extras) else 1
                    inn_runs += runs_tot
                    e["runs"] += runs_tot
                    e["balls"] += legal
                    e["wkts"] += len(deliv.get("wickets", []))
                    e["bnds"] += 1 if deliv.get("runs", {}).get("batter", 0) in (4, 6) else 0
                    e[f"{ph}_r"] += runs_tot
                    e[f"{ph}_b"] += legal
            if idx in (1, 2):
                e["inns"] += 1
                if inn_runs >= 200:
                    e["two_hundred"] += 1
                if idx == 1:
                    e["first_inns_tot"] += inn_runs
                    e["first_inns_n"] += 1
    def fmt_era(e):
        return {
            "avgFirstInns": round(e["first_inns_tot"] / max(1, e["first_inns_n"]), 1),
            "ppRR": round((e["pp_r"] / max(1, e["pp_b"])) * 6, 2),
            "midRR": round((e["mid_r"] / max(1, e["mid_b"])) * 6, 2),
            "deathRR": round((e["death_r"] / max(1, e["death_b"])) * 6, 2),
            "boundaryPct": round((e["bnds"] / max(1, e["balls"])) * 100, 1),
            "wktsPerInns": round(e["wkts"] / max(1, e["inns"]), 2),
            "totals200PlusPct": round((e["two_hundred"] / max(1, e["inns"])) * 100, 1),
        }

    intel = json.loads(INTEL_PATH.read_text(encoding="utf-8"))
    intel_by_team = {t["team"]: t for t in intel["teams"]}

    by_range = {}
    for i, a in enumerate(IMPACT_SEASONS):
        for b in IMPACT_SEASONS[i:]:
            seasons = IMPACT_SEASONS[i:IMPACT_SEASONS.index(b) + 1]
            by_range[a if a == b else f"{a}_{b}"] = build(docs, set(seasons), intel_by_team)
    teams_out = by_range["2023_2026"]["teams"]
    league_rows = by_range["2023_2026"]["leagueComparison"]

    out = {
        "version": "impact-player-2027-v1",
        "source": "Cricsheet IPL JSON replacements.match (2018-2026)",
        "iplEvolution": {
            "preRule2018_2022": fmt_era(era["2018_2022"]),
            "impactEra2023_2026": fmt_era(era["2023_2026"]),
        },
        "leagueComparison": league_rows,
        "teams": teams_out,
        "byRange": by_range,
    }
    OUT_PATH.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
