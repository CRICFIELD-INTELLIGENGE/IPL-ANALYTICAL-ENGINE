"""Parse the official TATA IPL 2027 auction list PDF into data/auction-2027/official-list.json.

Run only when BCCI publishes a new list (it is not part of the scheduled refresh):
  curl -L -o list.pdf "<pdf url>"
  python -I scripts/auction-2027/parse_official_pdf.py list.pdf "<pdf url>" "<article url>"

Needs PyMuPDF (`pip install pymupdf`). Columns are assigned by word x-position, so the
printed order of the PDF is kept exactly; the script refuses to write unless the list
numbers run 1..N without gaps and every row's name ends with the printed surname.
"""
import collections, datetime, hashlib, json, os, sys
import fitz

pdf_path, pdf_url, article_url = sys.argv[1], sys.argv[2], sys.argv[3]
out_path = os.path.join(os.path.dirname(__file__), "..", "..", "data", "auction-2027", "official-list.json")

COLS = [  # (field, x_lo, x_hi) by word centre, measured on the 3 Dec 2026 list
    ("sr", 0, 72), ("setNo", 72, 95), ("set", 95, 125), ("name", 125, 232),
    ("country", 232, 282), ("state", 282, 313), ("dob", 313, 352), ("age", 352, 368),
    ("specialism", 368, 416), ("bat", 416, 440), ("bowl", 440, 520),
    ("test", 520, 548), ("odi", 548, 573), ("t20", 573, 601), ("ipl", 601, 618),
    ("team2026", 618, 649), ("ipl2026", 649, 676), ("cua", 676, 710),
    ("reserve", 710, 736), ("surname", 736, 900),
]

def col(xc):
    for n, lo, hi in COLS:
        if lo <= xc < hi:
            return n
    return None

doc = fitz.open(pdf_path)
title = doc[0].get_text().splitlines()[0].strip()
rows, errors = [], []
for pno, page in enumerate(doc):
    buckets = collections.defaultdict(list)
    for w in page.get_text("words"):
        buckets[round((w[1] + w[3]) / 4)].append(w)  # 2pt line buckets
    lines, cur, last = [], [], None
    for k in sorted(buckets):
        if last is not None and k - last <= 1:
            cur += buckets[k]
        else:
            if cur: lines.append(cur)
            cur = list(buckets[k])
        last = k
    if cur: lines.append(cur)
    for ln in lines:
        cells = collections.defaultdict(list)
        for w in sorted(ln, key=lambda w: w[0]):
            cells[col((w[0] + w[2]) / 2)].append(w[4])
        if not cells.get("sr") or not cells["sr"][0].isdigit() or not cells.get("set"):
            continue  # header, title or page number
        g = lambda k: " ".join(cells.get(k, [])) or None
        num = lambda k: int(g(k)) if g(k) else None
        name, surname = g("name") or "", g("surname") or ""
        if not surname or not name.endswith(surname):
            errors.append(f"list no {g('sr')}: name '{name}' does not end with surname '{surname}'")
        rows.append({
            "listSrNo": num("sr"), "setNo": num("setNo"), "setCode": g("set"),
            "firstName": name[: len(name) - len(surname)].strip(), "surname": surname, "displayName": name,
            "country": g("country"), "stateAssociation": g("state"), "dob": g("dob"), "age": num("age"),
            "specialism": g("specialism"), "battingHand": g("bat"), "bowlingStyle": g("bowl"),
            "testCaps": num("test"), "odiCaps": num("odi"), "t20Caps": num("t20"), "iplCaps": num("ipl"),
            "team2026": g("team2026"), "ipl2026Matches": num("ipl2026"),
            "cappedStatus": g("cua"), "reservePriceLakh": num("reserve"), "page": pno + 1,
        })

if [r["listSrNo"] for r in rows] != list(range(1, len(rows) + 1)):
    errors.append("list numbers are not contiguous from 1")
if errors:
    sys.exit("refusing to write:\n" + "\n".join(errors))

sha = hashlib.sha256(open(pdf_path, "rb").read()).hexdigest()
json.dump({
    "source": {
        "title": title, "publisher": "BCCI / IPLT20", "articleUrl": article_url, "pdfUrl": pdf_url,
        "pdfSha256": sha, "retrievedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "parser": "scripts/auction-2027/parse_official_pdf.py (PyMuPDF word positions)",
    },
    "count": len(rows),
    "players": rows,
}, open(out_path, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
print(f"wrote {len(rows)} players, sha256 {sha[:12]}")
