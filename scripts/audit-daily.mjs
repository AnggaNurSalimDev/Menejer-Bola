// Daily calendar with actual full match engine; unattended user (no tactical changes or manual substitutions).
// CLI seed load. Declines job offers, stops on dismissal (rather than mix clubs).
import {createLeague, userFixture, userClub, setTraining, seasonOver, buildMatchTeams, matchReportFromState, effectiveLineup, overall, injuryWeeks, withAbsence} from '../src/engine/league.js';
import {withCareer, isMatchDay, advanceDay, closeUserRound, answerOffer, careerErrors, DAY} from '../src/engine/career.js';
import {createSimulation} from '../src/engine/simulation.js';
import {createRng} from '../src/engine/rng.js';
const seed=Number(process.argv[2]??1),load=Number(process.argv[3]??60);
let l=setTraining(withCareer(createLeague(seed)),{load}), n=0, days=0,lastMatch=null,offer=0,err=[],sacked=false;
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const sessions={latihan:0,istirahat:0,pemulihan:0,laga:0}, records=[], injuries=[], open=new Map(), ended=[], availability=[], base=Object.fromEntries(userClub(l).players.map(p=>[p.uid,overall(p)]));
function observe(before,next,origin){
 const old=new Map(userClub(before).players.map(p=>[p.uid,p])),now=userClub(next).players;
 for(const p of now){
  const was=old.get(p.uid);if(!p.absence&&open.has(p.uid)){const x=open.get(p.uid);ended.push({...x,dayEnd:next.career.day,days:(next.career.day-x.start)/DAY,rounds:next.week-x.week});open.delete(p.uid);}
  if(p.absence?.type==='cedera'&&(!was?.absence||was.absence.type!=='cedera'||p.absence.weeks>was.absence.weeks)&&!open.has(p.uid)){
   const x={uid:p.uid,origin,start:next.career.day,week:next.week,weeks:p.absence.weeks,detail:p.absence.detail};injuries.push(x);open.set(p.uid,x);
  }
 }
}
while(!seasonOver(l)&&!sacked){
 if(++days>1000)throw Error('daily loop');
 if(l.career.pending){
  if(l.career.pending.type==='dipecat'){sacked=true;break;}
  if(l.career.pending.type==='tawaran'){offer++;l=answerOffer(l,false);continue;}
  throw Error('unexpected pending');
 }
 if(!isMatchDay(l)){
  const before=l,{league:next,events}=advanceDay(l);
  if(events.some(e=>e.type==='latihanHarian')){sessions.latihan++;availability.push(userClub(before).players.filter(p=>!p.absence).length);}
  else if(next.career.todayKind==='istirahat')sessions.istirahat++;
  else if(next.career.todayKind==='pemulihan')sessions.pemulihan++;
  observe(before,next,'training/day');
  l=next;continue;
 }
 const fx=userFixture(l),tm=buildMatchTeams(l,fx),club=userClub(l);
 const pre=tm.home.players.filter(p=>p.role!=='GK').map(p=>tm.startEnergy[p.id]*100),abs=club.players.filter(p=>p.absence).length;
 const unavailable=tm.home.players.filter(p=>club.players.find(q=>p.id==='home-'+q.uid)?.absence).length;
 const sim=createSimulation(tm.home,tm.away,seed*10000+l.week+1,{startEnergy:tm.startEnergy,aiTeams:['away']});
 let s=sim.getState(),steps=0;while(s.period==='first'){s=sim.step();if(++steps>30000)throw Error('stall')}
 s=sim.startSecondHalf();while(s.period==='second'){s=sim.step();if(++steps>30000)throw Error('stall')}
 const report=matchReportFromState(s);
 const before=l,day=l.career.day, after=closeUserRound(l,s.stats.goals.home,s.stats.goals.away,null,report);
 const post=tm.home.players.filter(p=>p.role!=='GK').map(p=>userClub(after).players.find(q=>p.id==='home-'+q.uid)?.fit).filter(Number.isFinite);
 records.push({week:l.week,day,gap:lastMatch===null?null:(day-lastMatch)/DAY,pre:mean(pre),post:mean(post),players:pre.length,below75:pre.filter(x=>x<75).length,below50:pre.filter(x=>x<50).length,unavailable,abs,score:[s.stats.goals.home,s.stats.goals.away],injuries:report.injuries.length,reds:report.reds.length});
 observe(before,after,'match');lastMatch=day;n++;sessions.laga++;l=after;
 if(l.career.pending?.type==='dipecat')sacked=true;
}
err=careerErrors(l);
console.log(JSON.stringify({seed,load,n,sacked,offer,sessions,records,injuries,ended,censored:[...open.values()],playerSessions:availability.reduce((a,b)=>a+b,0),growth:mean(userClub(l).players.filter(p=>base[p.uid]!==undefined).map(p=>overall(p)-base[p.uid])),errors:err,finished:seasonOver(l)}))
