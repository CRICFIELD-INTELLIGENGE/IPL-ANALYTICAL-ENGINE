#!/usr/bin/env python3
"""
Repeatable ingestion script for CricField_Tactical_Master_282_TACTICAL_COMPLETE.xlsx.
Generates artifacts/api-server/data/auction-2027/tactical-master-282.json with
full validation of 282 sequential lots across 39 sets and 30 columns.
"""
import argparse
import hashlib
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

DEFAULT_XLSX = Path(
    r"C:\Users\KIIT0001\.gemini\antigravity\brain\527d9a2d-5358-4531-9547-730c29fb4f9d\.user_uploaded\media_1797249714831_054f30b1.xlsx"
)
DEFAULT_OUT = (
    Path(__file__).resolve().parents[2]
    / "artifacts"
    / "api-server"
    / "data"
    / "auction-2027"
    / "tactical-master-282.json"
)


def clean(val):
    if val is None:
        return None
    s = str(val).strip()
    if not s or s.lower() == "nill" or s in {"—", "-"}:
        return None
    return s


def split_list(val):
    s = clean(val)
    if not s:
        return []
    return [x.strip() for x in re.split(r"[;\n]+", s) if x.strip() and x.strip().lower() != "nill"]


def parse_phases(val):
    s = clean(val)
    if not s:
        return []
    low = s.lower()
    if "non-bowling" in low or "emergency only" in low:
        return []
    out = []
    if "powerplay" in low or re.search(r"\bpp\b", low):
        out.append("pp")
    if "middle" in low or re.search(r"\bmid\b", low):
        out.append("mid")
    if "death" in low:
        out.append("death")
    return out


def parse_positions(val):
    s = clean(val)
    if not s:
        return []
    return [x.strip() for x in re.split(r"[,;]+", s) if x.strip() and x.strip().lower() != "nill"]


def parse_xlsx(xlsx_path: Path):
    with zipfile.ZipFile(xlsx_path) as z:
        ns = {"a": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        ss = []
        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root.findall("a:si", ns):
                ss.append(
                    "".join(
                        t.text or ""
                        for t in si.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t")
                    )
                )
        ws = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))

        def col_idx(ref):
            c = "".join(ch for ch in ref if ch.isalpha())
            n = 0
            for ch in c:
                n = n * 26 + (ord(ch) - 64)
            return n - 1

        rows = []
        for row in ws.findall(".//a:sheetData/a:row", ns):
            vals = {}
            for c in row.findall("a:c", ns):
                idx = col_idx(c.attrib["r"])
                t = c.attrib.get("t")
                v = c.find("a:v", ns)
                is_el = c.find("a:is", ns)
                if t == "s" and v is not None:
                    vals[idx] = ss[int(v.text)]
                elif t == "inlineStr" and is_el is not None:
                    vals[idx] = "".join(
                        x.text or ""
                        for x in is_el.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t")
                    )
                elif v is not None:
                    vals[idx] = v.text
            if vals:
                rows.append([vals.get(i, "").strip() for i in range(30)])
    return rows


def main():
    parser = argparse.ArgumentParser(description="Import 282-player tactical master workbook.")
    parser.add_argument("--input", type=Path, default=DEFAULT_XLSX)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()

    if not args.input.exists():
        print(f"ERROR: Input workbook not found: {args.input}", file=sys.stderr)
        sys.exit(1)

    rows = parse_xlsx(args.input)
    if len(rows) != 283:
        raise ValueError(f"Expected 283 rows (1 header + 282 players), got {len(rows)}")

    records = []
    for r in rows[1:]:
        lot = int(r[0])
        set_no = int(r[1])
        base_lakh = int(float(r[11]))
        age_s = clean(r[4])
        age = int(float(age_s)) if age_s and age_s.replace(".", "", 1).isdigit() else None
        primary_skill = clean(r[12])
        secondary_skill = clean(r[13])
        raw_primary_phases = clean(r[16])
        raw_tactical_skills = split_list(r[19])
        exclude_bowling = bool(
            (raw_primary_phases and "non-bowling" in raw_primary_phases.lower())
            or (secondary_skill and "emergency bowling" in secondary_skill.lower())
            or any("emergency bowling" in s.lower() for s in raw_tactical_skills)
        )
        records.append(
            {
                "auctionSeason": 2027,
                "lot": lot,
                "setNo": set_no,
                "setCode": r[2],
                "name": r[3],
                "age": age,
                "country": r[5],
                "stateAssociation": clean(r[6]),
                "cappedStatus": r[7],
                "registeredCategory": r[8],
                "battingHand": clean(r[9]),
                "registeredBowlingStyle": clean(r[10]),
                "basePriceLakh": base_lakh,
                "primarySkill": primary_skill,
                "secondarySkill": secondary_skill,
                "primaryBatPositions": parse_positions(r[14]),
                "altBatPositions": parse_positions(r[15]),
                "primaryBowlPhases": parse_phases(r[16]),
                "altBowlPhases": parse_phases(r[17]),
                "excludeFromBowlingPools": exclude_bowling,
                "arOrientation": clean(r[18]),
                "tacticalSkillset": raw_tactical_skills,
                "wicketkeeping": clean(r[20]),
                "profileSources": split_list(r[21]),
                "officialRegistrationSource": clean(r[22]),
                "t20SampleCoverage": clean(r[23]),
                "recentT20Snapshot": clean(r[24]),
                "additionalEvidence": clean(r[25]),
                "scoutingStrengths": clean(r[26]),
                "engineGuidance": clean(r[27]),
                "performanceSources": split_list(r[28]),
                "reviewStatus": clean(r[29]),
            }
        )

    assert len(records) == 282, f"Expected 282 records, got {len(records)}"
    assert [x["lot"] for x in records] == list(range(1, 283)), "Lots not 1..282"
    sets = sorted({x["setNo"] for x in records})
    assert len(sets) == 39, f"Expected 39 sets, got {len(sets)}"
    missing_primary = [x["lot"] for x in records if not x["primarySkill"]]
    assert not missing_primary, f"Missing primarySkill for lots: {missing_primary}"
    stale_pending = [
        x["lot"]
        for x in records
        if x["reviewStatus"] and ("Pending" in x["reviewStatus"] or x["reviewStatus"].startswith("Provisional"))
    ]
    assert not stale_pending, f"Stale Pending/Provisional status for lots: {stale_pending}"

    sha = hashlib.sha256(
        json.dumps(records, sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()[:12]

    payload = {
        "version": f"2027.3-tactical-complete-{sha}",
        "source": "CricField_Tactical_Master_282_TACTICAL_COMPLETE.xlsx",
        "auctionSeason": 2027,
        "count": len(records),
        "setsCount": len(sets),
        "players": records,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Imported {len(records)} players across {len(sets)} sets -> {args.output}")
    print(f"Version: {payload['version']}")
    print(f"Excluded from bowling pools: {[x['name'] for x in records if x['excludeFromBowlingPools']]}")
    print(f"Recent T20 snapshots populated: {sum(1 for x in records if x['recentT20Snapshot'])}")
    print(f"Recent T20 snapshots missing: {sum(1 for x in records if not x['recentT20Snapshot'])}")


if __name__ == "__main__":
    main()
