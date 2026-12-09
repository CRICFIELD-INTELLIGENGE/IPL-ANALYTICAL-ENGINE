"""Per-player, per-IPL-season, per-team deployment counts (2008-2026) for the player card's
Season Tactical DNA. Raw sums only, so the site can add up any season or range of seasons.

bat  = [innings, runs, balls, boundaries, dots, entryOverSum, ppRuns, ppBalls, midRuns, midBalls, deathRuns, deathBalls, outs]
bowl = [innings, balls, conceded, wickets, dots, boundaries, firstOverSum, ppBalls, midBalls, deathBalls, overBalls[20]]
Conceded excludes byes/leg-byes; wickets exclude run outs and retirements (credited to the bowler only).
"""
import json
import sqlite3
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DB_PATH = ROOT / "sqlite.db"
OUT_PATH = ROOT / "artifacts/api-server/data/retention/player-season-dna.json"

TEAM_ID_MAP = {1: "SRH", 2: "RCB", 4: "MI", 6: "KKR", 7: "PBKS", 8: "DC", 9: "CSK", 10: "RR", 11: "DC", 12: "PBKS", 13: "LSG", 14: "GT", 15: "RCB",
               3: "RPS", 5: "GL", 16: "DCH", 17: "KTK", 18: "PWI", 19: "RPS"}  # defunct sides too: a player card covers every season
SEASON_YEAR = {"2007/08": 2008, "2009/10": 2010, "2020/21": 2020}
NOT_BOWLER = {"run out", "retired hurt", "retired out", "obstructing the field"}


def year_of(label: str) -> int:
    return SEASON_YEAR.get(label) or int(label[:4])


def phase(over_num: int) -> str:  # over_num 1-20
    return "pp" if over_num <= 6 else ("mid" if over_num <= 15 else "death")


def main() -> None:
    conn = sqlite3.connect(DB_PATH if DB_PATH.exists() else Path(__file__).resolve().parents[4] / "Data-Insight-Engine/sqlite.db")
    conn.row_factory = sqlite3.Row
    names = {r["player_id"]: r["name"] for r in conn.execute("SELECT player_id, name FROM players")}
    match_year = {r["match_id"]: year_of(r["season_id"]) for r in conn.execute("SELECT match_id, season_id FROM matches")}
    inn_team = {}
    for r in conn.execute("SELECT innings_id, batting_team_id, bowling_team_id FROM innings"):
        # an unmapped side skips only its own rows
        inn_team[r["innings_id"]] = (TEAM_ID_MAP.get(r["batting_team_id"]), TEAM_ID_MAP.get(r["bowling_team_id"]))
    wicket_kind = {r["delivery_id"]: (r["kind"], r["player_out_id"]) for r in conn.execute("SELECT delivery_id, kind, player_out_id FROM dismissals")}

    bat = defaultdict(lambda: {"inns": set(), "runs": 0, "balls": 0, "bnd": 0, "dots": 0, "entry": 0, "pp": [0, 0], "mid": [0, 0], "death": [0, 0], "outs": 0})
    bowl = defaultdict(lambda: {"inns": set(), "balls": 0, "runs": 0, "wkts": 0, "dots": 0, "bnd": 0, "first": {}, "pp": 0, "mid": 0, "death": 0, "ov": [0] * 20})

    q = ("SELECT delivery_id, match_id, innings_id, over_num + 1 AS ov, batter_id, bowler_id, batter_runs, extra_runs, total_runs, "
         "is_wide, is_noball, is_bye, is_legbye, is_boundary FROM deliveries ORDER BY innings_id, delivery_seq, delivery_id")
    for r in conn.execute(q):
        teams = inn_team.get(r["innings_id"])
        yr = match_year.get(r["match_id"])
        if not teams or not yr or not (1 <= r["ov"] <= 20):
            continue
        legal = 0 if (r["is_wide"] or r["is_noball"]) else 1
        ph = phase(r["ov"])
        br = r["batter_runs"] or 0
        b = bat[(r["batter_id"], yr, teams[0])] if teams[0] else None
        if b is not None and not r["is_wide"]:  # a wide is not a ball faced
            if r["innings_id"] not in b["inns"]:
                b["inns"].add(r["innings_id"])
                b["entry"] += r["ov"]
            b["runs"] += br
            b["balls"] += legal or (1 if r["is_noball"] else 0)
            b["bnd"] += 1 if r["is_boundary"] and br >= 4 else 0
            b["dots"] += 1 if (legal and br == 0) else 0
            b[ph][0] += br
            b[ph][1] += legal or (1 if r["is_noball"] else 0)
        k = wicket_kind.get(r["delivery_id"])
        if b is not None and k and k[1] == r["batter_id"] and k[0] not in ("retired hurt",):
            b["outs"] += 1

        if not teams[1]:
            continue
        w = bowl[(r["bowler_id"], yr, teams[1])]
        if r["innings_id"] not in w["first"]:
            w["first"][r["innings_id"]] = r["ov"]
        w["inns"].add(r["innings_id"])
        conceded = (r["total_runs"] or 0) - ((r["extra_runs"] or 0) if (r["is_bye"] or r["is_legbye"]) else 0)
        w["balls"] += legal
        w["runs"] += conceded
        w["wkts"] += 1 if (k and k[0] not in NOT_BOWLER) else 0
        w["dots"] += 1 if (legal and conceded == 0) else 0
        w["bnd"] += 1 if (r["is_boundary"] and br >= 4) else 0
        w[ph] += legal
        w["ov"][r["ov"] - 1] += legal

    out: dict[str, list] = defaultdict(list)
    keys = set(bat) | set(bowl)
    for pid, yr, team in sorted(keys, key=lambda x: (x[1], x[2])):
        a = bat.get((pid, yr, team))
        o = bowl.get((pid, yr, team))
        brow = [len(a["inns"]), a["runs"], a["balls"], a["bnd"], a["dots"], a["entry"], *a["pp"], *a["mid"], *a["death"], a["outs"]] if a and a["inns"] else None
        orow = [len(o["inns"]), o["balls"], o["runs"], o["wkts"], o["dots"], o["bnd"], sum(o["first"].values()), o["pp"], o["mid"], o["death"], o["ov"]] if o and o["balls"] else None
        if brow or orow:
            out[names.get(pid, str(pid))].append([yr, team, brow, orow])

    OUT_PATH.write_text(json.dumps({"source": "sqlite.db (IPL ball-by-ball, 2008-2026)", "players": out}, separators=(",", ":")))
    print(f"{len(out)} players, {sum(len(v) for v in out.values())} season-team rows -> {OUT_PATH} ({OUT_PATH.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
