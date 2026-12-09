"""One evidence-based segmentation for every IPL player, so every page labels a player the same way.

Role comes from what the player actually does in IPL matches (the last three seasons he played, career if fewer):
  overs bowled per match, balls faced per match and usual batting position.
Style (batting hand, bowling arm and type) comes from player-bio.json, then the 2027 official list.
Bowling phase role comes from the share of his overs in the powerplay (1-6), middle (7-15) and death (16-20).
Fewer than MIN_MATCHES matches in the window: the listed role is kept and marked evidence "listed".

Output: artifacts/ipl-analytics/public/data/player-segments.json
"""
import json
import re
import sqlite3
from collections import defaultdict
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parents[3]
REAL = ROOT if (ROOT / "sqlite.db").exists() else ROOT.parent / "Data-Insight-Engine"
WEB = ROOT / "artifacts/ipl-analytics"
OUT = WEB / "public/data/player-segments.json"
SEASON_YEAR = {"2007/08": 2008, "2009/10": 2010, "2020/21": 2020}
WINDOW = 3
MIN_MATCHES = 5

# Role thresholds (per match in the window). Tested by hand on the players named in the selftest below.
BOWLS_FULL = 2.5   # overs per match: a front-line bowling option
BOWLS_PART = 0.4   # overs per match: a regular part-time option (about one over every two or three matches)
BATS = 8           # balls faced per match: real batting duty
BATS_FULL = 15     # balls faced per match: a front-line batter


def year_of(label):
    return SEASON_YEAR.get(label) or int(label[:4])


def bowling_kind(style):
    s = (style or "").lower()
    if not s:
        return None
    left = "left" in s or s.startswith("sla") or "slow left" in s
    if "wrist" in s or "unorthodox" in s or "chinaman" in s:
        return {"type": "spin", "label": "Left-arm wrist spin" if left else "Wrist spin"}
    if "legbreak" in s or "leg break" in s or "leg-break" in s or "googly" in s:
        return {"type": "spin", "label": "Leg spin"}
    if "orthodox" in s or "slow left" in s:
        return {"type": "spin", "label": "Left-arm finger spin"}
    if "offbreak" in s or "off break" in s or "off-break" in s or "off spin" in s:
        return {"type": "spin", "label": "Off spin"}
    if any(k in s for k in ("fast", "medium", "seam", "pace")):
        return {"type": "pace", "label": ("Left-arm " if left else "Right-arm ") + ("fast" if "fast" in s and "medium" not in s else "fast-medium" if "fast" in s else "medium")}
    return None


def hand(style):
    s = (style or "").lower()
    return "Left" if s.startswith("l") or "left" in s else "Right" if s.startswith("r") or "right" in s else None


def bat_slot(pos):
    if pos is None:
        return None
    return "Opener" if pos <= 2 else "Top order" if pos <= 3 else "Middle order" if pos <= 5 else "Finisher" if pos <= 7 else "Lower order"


def bowl_phase(pp, mid, death):
    t = pp + mid + death
    if t < 60:
        return None
    p, m, d = pp / t, mid / t, death / t
    if d >= 0.45:
        return "Death specialist" if p < 0.25 else "Powerplay & death"
    if p >= 0.45:
        return "New-ball" if d < 0.25 else "Powerplay & death"
    if m >= 0.6:
        return "Middle overs"
    return "Multi-phase"


def classify(overs_pm, balls_pm, pos, keeper):
    bats_high = pos is not None and pos <= 7
    if overs_pm >= BOWLS_FULL:
        if balls_pm >= BATS_FULL and bats_high:
            return "All-rounder"
        if balls_pm >= BATS and bats_high:
            return "Bowling all-rounder"
        return "Bowler"
    if overs_pm >= BOWLS_PART and balls_pm >= BATS:
        return "Batting all-rounder"
    if overs_pm >= BOWLS_PART:
        return "Bowler"
    return "Wicketkeeper-batter" if keeper else "Batter"


LISTED = {"batter": "Batter", "batsman": "Batter", "bowler": "Bowler", "all-rounder": "All-rounder", "allrounder": "All-rounder",
          "wicketkeeper": "Wicketkeeper-batter", "wicketkeeper-batter": "Wicketkeeper-batter", "wk-batter": "Wicketkeeper-batter",
          "bat": "Batter", "bowl": "Bowler", "ar": "All-rounder", "wk": "Wicketkeeper-batter"}


def main():
    conn = sqlite3.connect(REAL / "sqlite.db")
    conn.row_factory = sqlite3.Row
    pid_cs = {r["player_id"]: r["cricsheet_id"] for r in conn.execute("SELECT player_id, cricsheet_id FROM players") if r["cricsheet_id"]}
    pid_name = {r["player_id"]: r["name"] for r in conn.execute("SELECT player_id, name FROM players")}
    match_year = {r["match_id"]: year_of(r["season_id"]) for r in conn.execute("SELECT match_id, season_id FROM matches")}

    # Appearances from the Cricsheet XIs (a player who neither batted nor bowled still played).
    apps = defaultdict(lambda: defaultdict(set))  # cs -> year -> {match}
    stumpings = defaultdict(lambda: defaultdict(int))  # cs -> year -> IPL stumpings (only the keeper can make one)
    for f in (REAL / "lib/cricket-data/raw").glob("*.json"):
        j = json.loads(f.read_text(encoding="utf-8"))
        info = j.get("info", {})
        if info.get("event", {}).get("name", "").find("Indian Premier League") < 0:
            continue
        yr = year_of(str(info.get("season")))
        reg = info.get("registry", {}).get("people", {})
        for names in info.get("players", {}).values():
            for n in names:
                if reg.get(n):
                    apps[reg[n]][yr].add(f.stem)
        for inn in j.get("innings", []):
            for ov in inn.get("overs", []):
                for d in ov.get("deliveries", []):
                    for w in d.get("wickets", []):
                        if w.get("kind") == "stumped":
                            for fl in w.get("fielders", []):
                                if reg.get(fl.get("name")):
                                    stumpings[reg[fl["name"]]][yr] += 1

    bat = defaultdict(lambda: defaultdict(lambda: {"balls": 0, "inns": set(), "pos": []}))
    bowl = defaultdict(lambda: defaultdict(lambda: [0, 0, 0]))  # legal balls pp/mid/death
    arrival = {}  # innings -> [player ids in order of arrival]
    q = ("SELECT match_id, innings_id, over_num + 1 AS ov, batter_id, non_striker_id, bowler_id, is_wide, is_noball "
         "FROM deliveries ORDER BY innings_id, delivery_seq, delivery_id")
    for r in conn.execute(q):
        yr = match_year.get(r["match_id"])
        if not yr or not (1 <= r["ov"] <= 20):
            continue
        order = arrival.setdefault(r["innings_id"], [])
        for p in (r["batter_id"], r["non_striker_id"]):
            if p is not None and p not in order:
                order.append(p)
                bat[p][yr]["pos"].append(len(order))
        b = bat[r["batter_id"]][yr]
        b["inns"].add(r["innings_id"])
        legal = not (r["is_wide"] or r["is_noball"])
        if not r["is_wide"]:
            b["balls"] += 1
        if legal:
            bowl[r["bowler_id"]][yr][0 if r["ov"] <= 6 else 1 if r["ov"] <= 15 else 2] += 1

    bios = json.loads((WEB / "public/data/player-bio.json").read_text(encoding="utf-8"))
    ident = json.loads((WEB / "public/data/player-recent-matches/index.json").read_text(encoding="utf-8"))
    bio_by_cs = {v[0]: k for k, v in ident["keys"].items()}
    official = json.loads((WEB / "src/data/auction-2027-official-list.json").read_text(encoding="utf-8"))["players"]
    norm = lambda s: re.sub(r"[^a-z]", "", (s or "").lower())
    ids27 = json.loads((WEB / "src/data/official-2027.json").read_text(encoding="utf-8")).get("identities", {})
    id27_by_cs = {v["canonicalId"][3:]: v for v in ids27.values() if str(v.get("canonicalId", "")).startswith("cs:")}
    off_by_name = {norm(p["name"]): p for p in official}

    out, by_bio = {}, {}
    for pid, cs in pid_cs.items():
        years = sorted(apps.get(cs, {}).keys())
        if not years:
            continue
        win = years[-WINDOW:]
        matches = sum(len(apps[cs][y]) for y in win)
        balls = sum(bat[pid][y]["balls"] for y in win)
        pos_list = [p for y in win for p in bat[pid][y]["pos"]]
        pos = round(median(pos_list)) if pos_list else None
        ph = [sum(bowl[pid][y][i] for y in win) for i in range(3)]
        overs = sum(ph) / 6
        bio_key = bio_by_cs.get(cs)
        bio = bios.get(bio_key, {}) if bio_key else {}
        off = off_by_name.get(norm(bio.get("fullName"))) or off_by_name.get(norm(bio.get("playerName"))) or off_by_name.get(norm(pid_name.get(pid)))
        i27 = id27_by_cs.get(cs, {})
        listed_role = (i27.get("role") or (off or {}).get("specialism") or bio.get("role") or "").lower()
        official_role = (i27.get("role") or (off or {}).get("specialism") or "").lower()  # bio roles are unreliable (Raina is "wicketkeeper" there)
        win_st = sum(stumpings[cs][y] for y in win) if cs in stumpings else 0
        listed_keeper = official_role.startswith("wicketkeeper")
        # Kept wicket in the window: two stumpings, or one for an officially listed keeper (one alone can be a stand-in spell).
        keeper = win_st >= 2 or (listed_keeper and win_st >= 1) or (listed_keeper and matches < MIN_MATCHES)
        bstyle = bio.get("bowlStyle") or i27.get("bowlingStyle") or (off or {}).get("bowlingStyle")
        kind = bowling_kind(bstyle)
        if matches >= MIN_MATCHES:
            role, evidence = classify(overs / matches, balls / matches, pos, keeper), "matches"
            # A listed all-rounder whose recent usage leans one way is that kind of all-rounder, not a specialist.
            if "all" in listed_role and role == "Bowler" and balls / matches >= 3:
                role = "Bowling all-rounder"
            elif "all" in listed_role and role == "Batter" and overs > 0:
                role = "Batting all-rounder"
        else:
            role = LISTED.get(listed_role, None)
            evidence = "listed" if role else "none"
        rec = {
            "name": bio.get("playerName") or pid_name.get(pid), "csName": pid_name.get(pid), "role": role, "evidence": evidence,
            "window": [win[0], win[-1]], "matches": matches,
            "battingHand": hand(bio.get("batStyle")), "battingSlot": bat_slot(pos) if balls >= 30 else None, "position": pos if balls >= 30 else None,
            "ballsPerMatch": round(balls / matches, 1) if matches else None, "oversPerMatch": round(overs / matches, 2) if matches else None,
            "bowlingType": kind["type"] if kind else None, "bowlingStyle": kind["label"] if kind else None,
            "bowlingPhase": bowl_phase(*ph) if kind or overs else None,
            "phaseOvers": [round(x / 6, 1) for x in ph],
            "keeper": keeper, "stumpings": win_st, "listedKeeper": listed_keeper, "age": (off or {}).get("age") or bio.get("age") or None,
            "country": bio.get("country") or (off or {}).get("country"),
        }
        out[cs] = rec
        if bio_key:
            by_bio[bio_key] = cs

    OUT.write_text(json.dumps({
        "source": "IPL ball-by-ball (sqlite.db) + Cricsheet XIs; styles from player-bio.json and the 2027 official list",
        "rules": {"window": f"last {WINDOW} IPL seasons played", "minMatches": MIN_MATCHES, "bowlsFull": BOWLS_FULL, "bowlsPart": BOWLS_PART, "bats": BATS, "batsFull": BATS_FULL,
                  "phases": "powerplay overs 1-6, middle 7-15, death 16-20"},
        "players": out, "byBio": by_bio,
    }, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {len(out)} players ({sum(1 for r in out.values() if r['evidence'] == 'matches')} from match evidence) to {OUT}")
    for n in ("Shivang Kumar", "Abhishek Sharma", "M Pathirana", "GF Linde", "HH Pandya", "RA Jadeja", "JJ Bumrah", "V Kohli", "MS Dhoni", "SP Narine", "AD Russell", "Rashid Khan", "Washington Sundar", "NT Ellis", "TM Head"):
        r = next((x for x in out.values() if x["name"] == n or pid_name.get(next((k for k, v in pid_cs.items() if out.get(v) is x), None)) == n), None)
        print(n, "->", r and {k: r[k] for k in ("role", "battingSlot", "bowlingStyle", "bowlingPhase", "oversPerMatch", "ballsPerMatch", "matches")})


if __name__ == "__main__":
    main()
