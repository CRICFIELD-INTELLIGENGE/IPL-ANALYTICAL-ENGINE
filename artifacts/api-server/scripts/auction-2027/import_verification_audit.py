# Imports the owner's 122-player verification audit (cricfield_122_verification_audit_v5.xlsx) as external
# evidence for players with no Cricsheet form. Never changes registry.json or any identity link.
# The workbook marks every match row "HOLD" (not production-verified), so everything here is provisional:
# the serving layer may use it for a provisional form score, labelled as such, at reduced weight.
#   python scripts/auction-2027/import_verification_audit.py data/auction-2027/external/verification-audit-v5/cricfield_122_verification_audit_v5.xlsx
import hashlib, json, os, re, sys, zipfile
import xml.etree.ElementTree as ET

X = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
RID = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
CUTOFF, FROM = '2026-12-07', '2025-12-08'  # the audit's own recent window (inclusive)

def sheets(path):
    z = zipfile.ZipFile(path)
    ss = [''.join(t.text or '' for t in si.iter(X + 't')) for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall(X + 'si')]
    rels = {r.attrib['Id']: r.attrib['Target'].lstrip('/') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
    def col(ref):
        n = 0
        for ch in re.match(r'[A-Z]+', ref).group(): n = n * 26 + ord(ch) - 64
        return n - 1
    out = {}
    for sh in ET.fromstring(z.read('xl/workbook.xml')).iter(X + 'sheet'):
        tgt = rels[sh.attrib[RID]]
        rows = []
        for r in ET.fromstring(z.read(tgt if tgt.startswith('xl/') else 'xl/' + tgt)).iter(X + 'row'):
            row = {}
            for c in r.findall(X + 'c'):
                t, v = c.attrib.get('t'), c.find(X + 'v')
                if t == 's': val = ss[int(v.text)]
                elif t == 'inlineStr': val = ''.join(x.text or '' for x in c.iter(X + 't'))
                elif v is None: val = None
                else:
                    try: val = float(v.text) if re.search(r'[.Ee]', v.text) else int(v.text)
                    except ValueError: val = v.text
                row[col(c.attrib['r'])] = val
            if row: rows.append([row.get(i) for i in range(max(row) + 1)])
        hdr = rows[0]
        out[sh.attrib['name']] = [{h: (r[i] if i < len(r) else None) for i, h in enumerate(hdr)} for r in rows[1:]]
    return out

def num(v):
    return v if isinstance(v, (int, float)) else None

def main(src):
    raw = open(src, 'rb').read()
    wb = sheets(src)
    master = {r['Auction no']: r for r in wb['Player master']}
    unresolved = {r['Auction no']: r['Remaining blocker'] for r in wb['V5 unresolved players']}
    rows = {}
    for r in wb['Match audit']:
        n = r['auction_no']
        # Provisional form uses senior T20 rows inside the audit's 12-month window only (no T10, Hundred, youth,
        # warm-up, district), and never participation-only rows. Blank numbers stay unknown, never zero.
        usable = (r['V4 format tier'] == 'Senior T20 candidate' and r['V4 eligible format & date'] == 1
                  and r['Cutoff classification'] == 'Within 12m' and str(r['date'] or '') >= FROM and str(r['date'] or '') <= CUTOFF
                  and not str(r['V5 structural findings'] or '').startswith('Participation-only'))
        rows.setdefault(n, []).append({
            'date': r['date'], 'competition': r['competition'], 'format': r['format'], 'team': r['team'], 'opponent': r['opponent'],
            'runs': num(r['runs']), 'balls': num(r['balls_faced']), 'notOut': None if r['not_out'] is None else bool(r['not_out']),
            'wickets': num(r['wickets']), 'runsConceded': num(r['runs_conceded']), 'legalBalls': num(r['legal_balls']),
            'tier': r['V4 format tier'], 'finding': r['V5 structural findings'], 'usedForForm': usable, 'sourceUrl': r['source_url'],
        })
    players = []
    for n, m in sorted(master.items()):
        rs = sorted(rows.get(n, []), key=lambda x: str(x['date']))
        f = [x for x in rs if x['usedForForm']]
        bat = [x for x in f if x['runs'] is not None]
        bat_b = [x for x in bat if x['balls'] is not None]
        bowl = [x for x in f if (x['legalBalls'] or 0) > 0]
        balls = sum(x['legalBalls'] for x in bowl); rc = sum(x['runsConceded'] or 0 for x in bowl); wk = sum(x['wickets'] or 0 for x in bowl)
        players.append({
            'listSrNo': n, 'name': m['Player'], 'originalGap': m['Original gap'], 'introduction': m['Player introduction'],
            'scoutingVerdict': m['Inherited scouting verdict'], 'evidenceStatus': m['Match evidence status'],
            'unresolved': unresolved.get(n), 'release': 'HOLD',
            'season1': None if not f else {
                'matches': len(f), 'from': f[0]['date'], 'to': f[-1]['date'], 'competitions': sorted({x['competition'] for x in f}),
                'batting': {'innings': len(bat), 'runs': sum(x['runs'] for x in bat), 'balls': sum(x['balls'] for x in bat_b),
                            'strikeRate': round(100 * sum(x['runs'] for x in bat_b) / sum(x['balls'] for x in bat_b), 1) if sum(x['balls'] for x in bat_b) else None},
                'bowling': {'innings': len(bowl), 'balls': balls, 'runs': rc, 'wickets': wk, 'economy': round(6 * rc / balls, 2) if balls else None},
            },
            'rows': rs,
        })
    out = {
        'source': {'file': os.path.basename(src), 'sha256': hashlib.sha256(raw).hexdigest(), 'version': 'V5', 'cutoff': CUTOFF, 'window': [FROM, CUTOFF],
                   'releaseRule': 'HOLD: every row is candidate evidence from public scorecards, not verified identity or completeness. Use only as provisional form, labelled, at reduced weight.'},
        'summary': {'players': len(players), 'withRows': sum(1 for p in players if p['rows']), 'withProvisionalForm': sum(1 for p in players if p['season1']),
                    'rows': sum(len(p['rows']) for p in players), 'formRows': sum(p['season1']['matches'] for p in players if p['season1']), 'unresolved': len(unresolved)},
        'players': players,
    }
    dst = os.path.join(os.path.dirname(os.path.abspath(src)), 'evidence.json')
    json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(out['summary']))

if __name__ == '__main__':
    main(sys.argv[1])
