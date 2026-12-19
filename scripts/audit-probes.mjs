// Isolated counterfactual tests and deterministic audit probes; no game formulas changed.
import {createLeague,userClub,userFixture,clubById,completeWeek,withAbsence,effectiveLineup,buyPlayer,sellPlayer,renewContract,playerValue,wageFor,overall,injuryWeeks,leagueErrors,seasonOver,quickResult,buildMatchTeams} from '../src/engine/league.js';
import {createDemoTeams} from '../src/engine/teams.js';
import {createSimulation} from '../src/engine/simulation.js';
import {validateMatchState} from '../src/engine/state.js';
import {matchRatings,emptyPlayerStat} from '../src/engine/playerStats.js';
import {rollSeverity,injuryChance} from '../src/engine/injury.js';
import {createRng} from '../src/engine/rng.js';
import {roundDates} from '../src/engine/calendar.js';
import {developMonth,retireChance,recoverDaily,trainDay} from '../src/engine/development.js';
import {planDay} from '../src/engine/career.js';
import {blunderScale,physicalScale,applyConfidenceEvent} from '../src/engine/condition.js';
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const rng=createRng(4771), severity=[], duration=[], hist={};
for(let i=0;i<20000;i++){const s=rollSeverity(rng),w=injuryWeeks(s,rng);severity.push(s);duration.push(w);hist[w]=(hist[w]??0)+1;}
const dates=roundDates(1), dmap={};
for(const w of Object.keys(hist).map(Number)){
 const v=[];for(let i=0;i+w<dates.length;i++)v.push((dates[i+w]-dates[i])/86400000);
 dmap[w]={min:Math.min(...v),max:Math.max(...v),mean:mean(v)};
}
const sched={start:new Date(dates[0]).toISOString().slice(0,10),end:new Date(dates.at(-1)).toISOString().slice(0,10),spanDays:(dates.at(-1)-dates[0])/86400000,rounds:dates.length};
let l=createLeague(2026),u=userClub(l);
const sample=u.players.find(p=>p.role!=='GK');
const growth=[];
for(const age of [18,21,24,27,30,33,36])for(const intensity of ['ringan','normal','berat'])for(const starter of [true,false]){
 const vals=[];for(let i=0;i<250;i++){let p={...sample,age,pot:Math.min(19.5,overall(sample)+3)};const before=overall(p), r=createRng(i+10);for(let m=0;m<12;m++)p=developMonth(p,r,{starter,training:{focus:'seimbang',intensity}});vals.push(overall(p)-before);}
 growth.push({age,intensity,starter,mean:mean(vals)});
}
const recovery=[];
for(const load of [0,60,100])for(const start of [65,100]){
 let fit=start,acc=0;const output=[];
 // Controlled cycle: 6-point energy? use fixed post-match fit 63.5 for fresh and 30.5 for tired; recover on next day then following non-match days.
 fit=start===100?63.5:30.5;
 for(let gap=1;gap<=7;gap++){
  if(gap===1)fit=recoverDaily(fit,'pemulihan');else{const p=planDay(acc,load,false);acc=p.acc;fit=recoverDaily(fit,p.kind);}
  output.push(fit);
 }
 recovery.push({load,start,post:start===100?63.5:30.5,afterRestDays:output});
}
const market=[];for(const p of l.market.players){
 const bought=buyPlayer(l,p.uid);if(bought.error)continue;const newP=userClub(bought.league).players.find(q=>!u.players.some(r=>r.uid===q.uid));const sold=sellPlayer(bought.league,newP.uid);
 market.push({value:playerValue(p),buyCost:l.budget-bought.league.budget,sale:sold.league.budget-bought.league.budget,net:sold.league.budget-l.budget,age:p.age,contract:newP.contract.seasons,errors:[...leagueErrors(bought.league),...leagueErrors(sold.league)]});
}
const renew=[];for(const p of u.players.filter(p=>p.contract.seasons<3)){
 const x=renewContract(l,p.uid,3);const q=userClub(x.league).players.find(q=>q.uid===p.uid);
 renew.push({age:p.age,prior:p.contract.seasons,new:q.contract.seasons,wageBefore:p.contract.wage,wageAfter:q.contract.wage});
}
// Forced injury absent until batch count reaches zero: reproduce actual calendar days.
const absentProbe=[];for(const w of [1,2,3,5,6,10]){
 let x=createLeague(2026), p=userClub(x).players[1];
 x={...x,clubs:x.clubs.map(c=>c.id===x.userClubId?{...c,players:c.players.map(q=>p.uid===q.uid?withAbsence(q,'cedera',w,'audit'):q)}:c)};
 const start=x.week; const identical=[];while(x.week<start+w&& !seasonOver(x)){
  const f=userFixture(x);
  x=completeWeek(x,0,0);
  identical.push(userClub(x).players.find(q=>q.uid===p.uid).absence?.weeks??0);
 }
 absentProbe.push({weeks:w,batches:identical,calendarDays:((dates[x.week]-dates[start])/86400000),available:!userClub(x).players.find(q=>q.uid===p.uid).absence});
}
// Force all natural keepers absent and see whether game substitutes an outfield or fails.
const missingGK={};try{
 let x={...l,clubs:l.clubs.map(c=>c.id===l.userClubId?{...c,players:c.players.map(p=>p.role==='GK'?withAbsence(p,'cedera',2,'audit'):p)}:c)};
 while(!userFixture(x))x=completeWeek(x,0,0);
 const tm=buildMatchTeams(x);missingGK.selectedRole=userClub(x).players.find(p=>'home-'+p.uid===tm.home.players.find(p=>p.role==='GK').id)?.role;
 const sim=createSimulation(tm.home,tm.away,1);missingGK.stateErrors=validateMatchState(sim.getState());
}catch(e){missingGK.error=String(e)}
const tm=createDemoTeams(2026),sim=createSimulation(tm.home,tm.away,1);
const st=sim.getState(),p=st.players.find(p=>p.teamId==='home'&&p.role==='ST');
const synthetic={...st,tick:6000,stats:{...st.stats,goals:{home:1,away:0}},players:st.players.map(q=>q.id===p.id?{...q,subbedOn:5700}:q),pstats:{[p.id]:{...emptyPlayerStat(),goals:1}}};
const mr=matchRatings(synthetic),shortAppearance={minutes:4.5,goalEvents:synthetic.pstats[p.id].goals,goalInRatings:mr[p.id]?.goals??0,playerRated:!!mr[p.id]};
const forcedSendOff={};try{const x=createSimulation(tm.home,tm.away,1,{startSentOff:tm.home.players.filter(p=>p.role!=='GK').slice(0,5).map(p=>p.id)});forcedSendOff.before=x.getState().period;forcedSendOff.stateErrors=validateMatchState(x.getState());forcedSendOff.after=x.step().period;}catch(e){forcedSendOff.error=String(e);}
const psych=[];for(const energy of [1,0.8,0.5,0.2])for(const confidence of [0.2,0.6,1])for(const pressured of [false,true]){
 const test={...p,condition:{...p.condition,energy,confidence,form:0}};psych.push({energy,confidence,pressured,physical:physicalScale(test),blunder:blunderScale(test,{pressured})});
}
console.log(JSON.stringify({injury:{N:duration.length,meanWeeks:mean(duration),hist,severityCounts:Object.fromEntries(['ringan','sedang','berat'].map(s=>[s,severity.filter(x=>x===s).length])),calendarDaysByWeeks:dmap,absentProbe,relativeHazardAtEnergy:[1,.8,.5,.2].map(e=>({energy:e,chance:injuryChance({condition:{energy:e}})}))},sched,growth,retire:[30,33,34,35,36,37,38].map(age=>({age,chance:retireChance(age)})),recovery,market,renew,shortAppearance,forcedSendOff,missingGK,psych},null,2))
