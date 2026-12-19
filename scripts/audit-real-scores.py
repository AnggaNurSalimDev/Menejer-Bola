"""Aggregate public-domain openfootball score files after downloading them separately.
Usage: python scripts/audit-real-scores.py /path/to/score-files > docs/audit/real-score-baselines.json
Expected filenames YYYY-YY-en.TIER.json, from https://github.com/openfootball/football.json .
Record and exclude missing/incomplete seasons; do not count playoffs or point deductions.
"""
import collections as C, datetime as D, hashlib, json, pathlib, re, sys
folder=pathlib.Path(sys.argv[1])
out=[]
for path in sorted(folder.glob('*-en.*.json')):
    season,tier=re.fullmatch(r'(\d{4}-\d{2})-en\.(\d+)\.json',path.name).groups()
    src=f'{season}/en.{tier}.json'
    raw=path.read_bytes()
    meta=dict(season=season,tier=int(tier),path=src,sha=hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest(),url=f'https://github.com/openfootball/football.json/blob/master/{src}')
    try:
        data=json.loads(raw)
        regular=[m for m in data['matches'] if re.fullmatch(r'(Regular, )?Matchday \d+',m.get('round',''))]
        teams=set(t for m in regular for t in (m['team1'],m['team2']))
        games=[m for m in regular if len(m.get('score',{}).get('ft',[]))==2 and all(isinstance(x,int) for x in m['score']['ft'])]
        expected=len(teams)*(len(teams)-1)
        assert len(games)==len(regular)==expected==len(set((m['team1'],m['team2']) for m in games)) and expected, 'regular season incomplete'
        pts=C.Counter({t:0 for t in teams}); dates=C.defaultdict(list); hist=C.Counter();tot=C.Counter()
        r=dict(**meta,name=data['name'],teams=len(teams),matches=len(games),excluded=len(data['matches'])-len(regular),goals=0,homeGoals=0,awayGoals=0,homeWins=0,draws=0,awayWins=0,goalless=0,threeMargin=0,cleanSheets=0)
        for m in games:
            h,a=m['score']['ft'];r['goals']+=h+a;r['homeGoals']+=h;r['awayGoals']+=a;r['homeWins']+=h>a;r['draws']+=h==a;r['awayWins']+=h<a;r['goalless']+=h+a==0;r['threeMargin']+=abs(h-a)>=3;r['cleanSheets']+=(h==0)+(a==0)
            hist[f'{h}-{a}']+=1;tot[h+a]+=1
            pts[m['team1']]+=3 if h>a else 1 if h==a else 0;pts[m['team2']]+=3 if a>h else 1 if h==a else 0
            for t in (m['team1'],m['team2']): dates[t].append(D.date.fromisoformat(m['date']))
        rest=C.Counter(dict(twoOrLess=0,three=0,fourFive=0,sixOrMore=0,total=0))
        for ds in dates.values():
            ds.sort()
            for x,y in zip(ds,ds[1:]):
                d=(y-x).days
                rest['total']+=1;rest['twoOrLess' if d<=2 else 'three' if d==3 else 'fourFive' if d<=5 else 'sixOrMore']+=1
        r.update(scoreHistogram=dict(hist),totalHistogram=dict(tot),restDays=dict(rest),pointsSpread=max(pts.values())-min(pts.values()))
        out.append(r)
    except (ValueError,KeyError,TypeError,AssertionError) as e:
        meta.pop('sha',None)
        out.append(dict(**meta,error=f'{type(e).__name__}: {e}'))
print(json.dumps(out,indent=2,ensure_ascii=False))
