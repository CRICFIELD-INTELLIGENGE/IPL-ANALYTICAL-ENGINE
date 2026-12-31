"""One-off: pull IPL balls out of the Ganjoo mixed-format CSV into a compact columnar JSON for the pitchmap prototype.
Usage: python scripts/extract-ganjoo-ipl.py <path to odata_full.csv>
The output (data/ganjoo/ipl.json) is git-excluded: do not publish it until permission from the data's author is in hand."""
import json, sys, pandas as pd

SRC = sys.argv[1]
TEAM = {"Rajasthan Royals": "RR", "Royal Challengers Bengaluru": "RCB", "Royal Challengers Bangalore": "RCB", "Punjab Kings": "PBKS", "Kings XI Punjab": "PBKS",
        "Chennai Super Kings": "CSK", "Sunrisers Hyderabad": "SRH", "Kolkata Knight Riders": "KKR", "Delhi Capitals": "DC", "Delhi Daredevils": "DC",
        "Mumbai Indians": "MI", "Lucknow Super Giants": "LSG", "Gujarat Titans": "GT"}
BOWLER_WKT = {"Caught", "Bowled", "Lbw", "CaughtAndBowled", "CaughtSub", "Stumped", "HitWicket"}
use = ["competition", "matchDate", "inns", "over", "battingTeam", "bowlingTeam", "batsman", "bowler", "bowlerType", "length", "line", "shot_type", "area", "control", "runs_scored", "ballfaced", "is_wicket", "dismissalType", "dismissedPlayer", "shot_angle", "shot_magnitude"]
parts = [c[c["competition"].fillna("").str.contains("IPL|Indian Premier League", case=False)] for c in pd.read_csv(SRC, usecols=use, chunksize=500000, low_memory=False)]
d = pd.concat(parts).reset_index(drop=True)
d["y"] = pd.to_datetime(d["matchDate"], errors="coerce").dt.year
d = d.dropna(subset=["y", "batsman", "bowler", "over"])
unknown = set(d["battingTeam"].unique()) - set(TEAM)
if unknown: print("unmapped teams (kept as-is):", unknown)
tables, cols = {}, {}
def idx(name, s):
    s = s.fillna("").astype(str).str.strip()
    cats = pd.Categorical(s); tables[name] = [str(c) for c in cats.categories]; cols[name] = cats.codes.astype(int).tolist()
idx("bat", d["batsman"]); idx("bowl", d["bowler"]); idx("btype", d["bowlerType"]); idx("len", d["length"]); idx("line", d["line"]); idx("shot", d["shot_type"]); idx("area", d["area"]); idx("ctl", d["control"])
idx("bteam", d["battingTeam"].map(TEAM).fillna(d["battingTeam"])); idx("wteam", d["bowlingTeam"].map(TEAM).fillna(d["bowlingTeam"]))
cols["y"] = d["y"].astype(int).tolist(); cols["inn"] = d["inns"].fillna(0).astype(int).tolist(); cols["ov"] = d["over"].astype(int).tolist()
cols["r"] = d["runs_scored"].fillna(0).astype(int).tolist(); cols["f"] = d["ballfaced"].fillna(0).astype(int).tolist()
cols["a"] = d["shot_angle"].fillna(-1).round().astype(int).tolist(); cols["m"] = d["shot_magnitude"].fillna(-1).round().astype(int).tolist()
out = (d["is_wicket"].fillna(0).astype(int) == 1) & (d["dismissedPlayer"] == d["batsman"])
cols["o"] = out.astype(int).tolist()
cols["k"] = (out & d["dismissalType"].isin(BOWLER_WKT)).astype(int).tolist()
json.dump({"source": "odata_full.csv (Ganjoo), IPL rows only", "rows": len(d), "years": [int(d["y"].min()), int(d["y"].max())], "tables": tables, "cols": cols}, open("data/ganjoo/ipl.json", "w"), separators=(",", ":"))
print("rows", len(d), "years", d["y"].min(), d["y"].max())
