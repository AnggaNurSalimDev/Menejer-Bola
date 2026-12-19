"""Summarize JSONL audit output. Usage: python scripts/audit-aggregate.py MATCH_DIR CAREER_DIR DAILY_DIR SUBS_JSONL > docs/audit/game-summary.json"""
import collections as C, glob, json, math, pathlib, statistics as S, sys
def lines(p):
    return [json.loads(x) for f in sorted(glob.glob(str(pathlib.Path(p)/'*.jsonl'))) for x in open(f) if x.strip()]
def mean(a): return S.mean(a) if a else None
def interval(a):
    n=len(a);m=mean(a)
    if n<2:return {'n':n,'mean':m,'ci95':None}
    e=1.96*S.stdev(a)/math.sqrt(n)
    return {'n':n,'mean':m,'ci95':[m-e,m+e]}
def wilson(k,n):
    if not n:return None
    p=k/n;z=1.96;den=1+z*z/n;mid=(p+z*z/(2*n))/den;e=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den
    return {'n':n,'count':k,'rate':p,'ci95':[max(0,mid-e),min(1,mid+e)]}
def sum_stat(x,k,sub=None):return sum(v if sub is None else v[sub] for v in x['stats'][k].values())
m=lines(sys.argv[1]);c=lines(sys.argv[2]);d=lines(sys.argv[3]);sub=[json.loads(x) for x in open(sys.argv[4]) if x.strip()]
assert len({(x['scenario'],x['seed']) for x in m})==len(m)
assert len({(x['seed'],x['season']) for x in c})==len(c)
assert len({(x['seed'],x['load']) for x in d})==len(d)
out={'matchTotal':len(m),'careerSeasons':len(c),'dailyFullMatches':sum(x['n'] for x in d),'subProbeMatches':len(sub),'match':{},'career':{},'daily':{},'subs':{},'paired':{}}
for k in sorted(set(x['scenario'] for x in m)):
    a=[x for x in m if x['scenario']==k];n=len(a);h=[x['stats']['goals']['home'] for x in a];v=[x['stats']['goals']['away'] for x in a];g=[i+j for i,j in zip(h,v)]
    st={n:interval([sum_stat(x,n,s) for x in a]) for n,s in [('fouls',None),('yellows',None),('reds',None),('offsides',None),('injuries',None),('subs',None),('saves','caught'),('penalties','awarded'),('shots','total'),('passes','attempted'),('tackles','attempted'),('crosses','attempted'),('corners','taken'),('headers','shots')]}
    st['savesCaught']=st.pop('saves');st['savesParried']=interval([sum_stat(x,'saves','parried') for x in a])
    shots=sum(sum_stat(x,'shots','total') for x in a);on=sum(sum_stat(x,'shots','onTarget') for x in a);passes=sum(sum_stat(x,'passes','attempted') for x in a)
    exposure=sum(x['playerTicks'] for x in a)*1.5/6000
    events=sum(sum_stat(x,'injuries') for x in a)
    q=[sum(x['quick'].values()) for x in a]
    r={'n':n,'seedMin':min(x['seed'] for x in a),'seedMax':max(x['seed'] for x in a),'goals':interval(g),'homeGoals':interval(h),'awayGoals':interval(v),'homeWins':wilson(sum(i>j for i,j in zip(h,v)),n),'draws':wilson(sum(i==j for i,j in zip(h,v)),n),'awayWins':wilson(sum(i<j for i,j in zip(h,v)),n),'goalless':wilson(g.count(0),n),'margin3':wilson(sum(abs(i-j)>=3 for i,j in zip(h,v)),n),'scoreHistogram':dict(C.Counter(f'{i}-{j}' for i,j in zip(h,v))),'totalHistogram':dict(C.Counter(g)),'quickGoals':interval(q),'fullMinusQuick':interval([i-j for i,j in zip(g,q)]),'quickDraws':wilson(sum(x['quick']['home']==x['quick']['away'] for x in a),n),'quickExpectedUncappedGoals':mean([1.05*(1.1*math.exp(.21*(x['strength'][0]-x['strength'][1]))+math.exp(-.21*(x['strength'][0]-x['strength'][1]))) for x in a]),'events':st,'onTargetRate':on/shots,'goalPerShot':sum(g)/shots,'passCompletion':sum(sum_stat(x,'passes','completed') for x in a)/passes,'tackleWinRate':sum(sum_stat(x,'tackles','won') for x in a)/sum(sum_stat(x,'tackles','attempted') for x in a),'possessionHome':mean([x['stats']['possessionTicks']['home']/sum(x['stats']['possessionTicks'].values()) for x in a]),'injuryEvents':events,'playerHours':exposure,'injuryRate1000':events*1000/exposure,'severity':dict(C.Counter(i['severity'] for x in a for i in x['injuries'])),'homeEndFit':interval([x['players']['home']['endFit'] for x in a if x['players']['home']['endFit'] is not None]),'awayEndFit':interval([x['players']['away']['endFit'] for x in a if x['players']['away']['endFit'] is not None]),'goalsMinusPlayerGoals':sum(p['goalMismatch'] for x in a for p in x['players'].values()),'ratedAt10':sum(p['ratedAt10'] for x in a for p in x['players'].values()),'ratedPlayers':sum(p['rated'] for x in a for p in x['players'].values()),'stateErrors':sum(len(x['stateErrors']) for x in a),'minPlayers':min(x['minPlayers'] for x in a),'maxPlayers':max(x['maxPlayers'] for x in a),'maxSubs':max(x['maxSubs'] for x in a)}
    if k.startswith('gap'):
        r['strongWins']=wilson(sum((i>j if x['strongHome'] else j>i) for x,i,j in zip(a,h,v)),n)
        r['weakWins']=wilson(sum((i<j if x['strongHome'] else j<i) for x,i,j in zip(a,h,v)),n)
        r['strongGoals']=mean([i if x['strongHome'] else j for x,i,j in zip(a,h,v)])
        r['weakGoals']=mean([j if x['strongHome'] else i for x,i,j in zip(a,h,v)])
    out['match'][k]=r
base={x['seed']:x for x in m if x['scenario']=='equal'}
for k in ['lowblock','press','wing','tired','mirror','swapstyle']:
    a=[x for x in m if x['scenario']==k and x['seed'] in base]
    if not a:continue
    def diff(fn):return interval([fn(x)-fn(base[x['seed']]) for x in a])
    out['paired'][k]={'homeGoalDelta':diff(lambda x:x['stats']['goals']['home']),'awayGoalDelta':diff(lambda x:x['stats']['goals']['away']),'goalDifferenceDelta':diff(lambda x:x['stats']['goals']['home']-x['stats']['goals']['away']),'homeEndFitDelta':interval([x['players']['home']['endFit']-base[x['seed']]['players']['home']['endFit'] for x in a if x['players']['home']['endFit'] is not None and base[x['seed']]['players']['home']['endFit'] is not None]),'homeShotsDelta':diff(lambda x:x['stats']['shots']['home']['total'])}
for t in ['1','2','3']:
    r=C.Counter()
    for x in c:r.update(x['bins'][t])
    out['career']['tier'+t]=dict(r)
out['career']['errors']=[{'seed':x['seed'],'season':x['season'],'errors':x['errors']} for x in c if x['errors']]
out['career']['absenceSlots']={'unavailable':sum(x['unavailable'] for x in c),'slots':sum(x['slots'] for x in c),'missingNaturalKeeperRounds':sum(x['missingGK'] for x in c)}
out['career']['financialResidualMax']=max(x['financialResidual'] for x in c)
out['career']['negativeBudgetRounds']=sum(x['negativeBudgetRounds'] for x in c)
out['career']['movement']=dict(C.Counter({k:sum(x['movement'][k] for x in c) for k in ['1','2','3']}))
out['career']['gaps']=dict(C.Counter({k:sum(x['gaps'][k] for x in c) for k in ['twoOrLess','three','fourFive','sixOrMore','total']}))
out['career']['initialContracts']=dict(C.Counter({k:sum(x['initialContracts'].get(k,0) for x in c if x['season']==1) for k in ['1','2','3','4']}))
out['career']['ageContracts']={k:{'n':sum(x['ageContracts'].get(k,{}).get('n',0) for x in c if x['season']==1),'seasons':sum(x['ageContracts'].get(k,{}).get('seasons',0) for x in c if x['season']==1)} for k in ['under24','24-29','30+']}
out['career']['seasonSummary']={}
for s in sorted(set(x['season'] for x in c)):
    a=[x for x in c if x['season']==s]
    out['career']['seasonSummary'][s]={'runs':len(a),'budgetStart':interval([x['initial']['budget'] for x in a]),'budgetEnd':interval([x['next']['budget'] for x in a]),'wageIncomeRatio':interval([x['wageround']/x['incomeRound'] for x in a]),'netOnIdleRounds':interval([x['emptyRoundIncome'] for x in a]),'worldQuality':interval([x['next']['worldQuality'] for x in a]),'worldAge':interval([x['next']['worldAge'] for x in a]),'worldValue':interval([x['next']['worldValue'] for x in a]),'userQuality':interval([x['next']['quality'] for x in a]),'userSize':interval([x['next']['size'] for x in a]),'newcomerAge':interval([y for x in a for y in x['newcomerAge']]),'exitAge':interval([y for x in a for y in x['ageExit']])}
for load in sorted(set(x['load'] for x in d)):
    a=[x for x in d if x['load']==load];r=[y for x in a for y in x['records']];p=sum(y['players'] for y in r);ij=[y for x in a for y in x['injuries']];en=[y for x in a for y in x['ended']];train=sum(x['playerSessions'] for x in a)
    out['daily'][load]={'runs':len(a),'matches':len(r),'finishes':sum(x['finished'] for x in a),'sacks':sum(x['sacked'] for x in a),'offers':sum(x['offer'] for x in a),'preFit':mean([y['pre'] for y in r]),'postFit':mean([y['post'] for y in r]),'below75':sum(y['below75'] for y in r)/p,'below50':sum(y['below50'] for y in r)/p,'unavailable':sum(y['unavailable'] for y in r),'trainingDays':sum(x['sessions']['latihan'] for x in a),'playerSessionsApprox':train,'matchInjuries':sum(y['origin']=='match' for y in ij),'otherInjuries':sum(y['origin']!='match' for y in ij),'completedInjuryDays':{'n':len(en),'median':S.median([y['days'] for y in en]) if en else None,'min':min([y['days'] for y in en],default=None),'max':max([y['days'] for y in en],default=None)},'censored':sum(len(x['censored']) for x in a),'growth':mean([x['growth'] for x in a]),'errors':[x['errors'] for x in a if x['errors']],'byGap':{str(g):{'n':sum(y['gap']==g for y in r),'preFit':mean([y['pre'] for y in r if y['gap']==g])} for g in sorted(set(y['gap'] for y in r if y['gap'] is not None))}}
out['subs']={'n':len(sub),'teamMatches':2*len(sub),'above3Windows':sum(v>3 for x in sub for v in x['windows'].values()),'maxWindows':max([v for x in sub for v in x['windows'].values()],default=0),'maxSubs':max([v for x in sub for v in x['subs'].values()],default=0)}
print(json.dumps(out,indent=2,ensure_ascii=False))
