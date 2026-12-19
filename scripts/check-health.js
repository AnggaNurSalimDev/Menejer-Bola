// Regresi dan kalibrasi terukur; basis UEFA ECIS 2001–2019, paparan jam pemain.
import assert from 'node:assert/strict';
import { createRng } from '../src/engine/rng.js';
import { INJURY, injuryChance, exposureInjuryChance, rollSeverity, injuryDays } from '../src/engine/injury.js';
import { carriedFit, withAbsence, refreshAbsence, createLeague, completeWeek, userFixture, clubById, simulateToUserMatch, packLeague, parseLeague, isAvailable, seasonOver, effectiveLineup, setTraining, matchReportFromState, buildMatchTeams, coverShortSquads } from '../src/engine/league.js';
import { recoverDaily } from '../src/engine/development.js';
import { roundDate } from '../src/engine/calendar.js';
import { HALF_TICKS } from '../src/engine/constants.js';
import { withCareer, isMatchDay, advanceDay, closeUserRound } from '../src/engine/career.js';
import { createMatchState } from '../src/engine/state.js';

const DAY=86400000, day=Date.UTC(2026,7,1);
let p=withAbsence({absence:null},'cedera',1,'ringan',day,3);
assert.equal(p.absence.days,3);
assert.equal(p.absence.untilDay,day+3*DAY);
p=withAbsence(p,'skors',2,'merah',day);
assert.equal(refreshAbsence(p,day+2*DAY).absence.days,1);
assert.equal(refreshAbsence(p,day+3*DAY).absence.type,'skors');
assert.equal(refreshAbsence(p,day+3*DAY).absence.weeks,2);
assert.equal(refreshAbsence({absence:{type:'cedera',weeks:1,detail:'ringan',untilDay:day+7*DAY}},day+3*DAY).absence.weeks,1);
assert.throws(()=>withAbsence({absence:null},'cedera',1,'ringan',day,8));
assert.equal(exposureInjuryChance('match',0),0);
assert.ok(exposureInjuryChance('match',1.5,70)>exposureInjuryChance('match',1.5,100));
assert.ok(exposureInjuryChance('match',1.5)>exposureInjuryChance('postMatch',1.5));
assert.equal(carriedFit(100,.32),72);
assert.ok(carriedFit(80,.12)>=57 && carriedFit(80,.12)<80);
assert.ok(carriedFit(100,.9)>carriedFit(100,.32));

const n=200000, rng=createRng(72613), data={samples:n};
let survival=1;
for(let i=0;i<2*HALF_TICKS;i++) survival*=1-injuryChance({condition:{energy:1-.68*i/(2*HALF_TICKS)}});
let live=0, total=0,training=0,quick=0;
const sums={match:{sum:0,short:0,severe:0,max:0},training:{sum:0,short:0,severe:0,max:0}};
for(let i=0;i<n;i++){
 const hurt=rng.chance(1-survival);
 live+=+hurt;
 total+=+(hurt||rng.chance(exposureInjuryChance('postMatch',1.5)));
 quick+=+rng.chance(exposureInjuryChance('match',1.5));
 training+=+rng.chance(exposureInjuryChance('training',INJURY.trainingSessionHours));
 for(const k of Object.keys(sums)){
  const sev=rollSeverity(rng,k),d=injuryDays(sev,rng),s=sums[k];
  assert.ok(sev==='ringan'?d>=1&&d<=7:sev==='sedang'?d>=8&&d<=28:d>=29&&d<=252);
  s.sum+=d;s.short+=+(d<=7);s.severe+=+(d>28);s.max=Math.max(s.max,d);
 }
}
for(const [k,v] of Object.entries({onField:live,fullMatch:total,quickMatch:quick,training}))data[k+'Per1000h']=v/n*1000/1.5;
for(const [k,v] of Object.entries(sums)) data[k+'Duration']={meanDays:v.sum/n,shortPct:100*v.short/n,severePct:100*v.severe/n,maxDays:v.max};
assert.ok(data.fullMatchPer1000h>=21&&data.fullMatchPer1000h<=27);
assert.ok(data.quickMatchPer1000h>=21&&data.quickMatchPer1000h<=27);
assert.ok(data.trainingPer1000h>=3&&data.trainingPer1000h<=3.8);
assert.ok(data.matchDuration.meanDays>=18&&data.matchDuration.meanDays<=24);
assert.ok(data.trainingDuration.meanDays>=15&&data.trainingDuration.meanDays<=21);
assert.ok(data.matchDuration.shortPct>=44&&data.matchDuration.shortPct<=53);
assert.ok(data.trainingDuration.shortPct>=47&&data.trainingDuration.shortPct<=57);

const fitness=(interval,kind,cost=.68)=>{let fit=100,arr=[];for(let m=0;m<12;m++){arr.push(fit);fit=carriedFit(fit,Math.max(0,fit/100-cost));for(let d=1;d<interval;d++)fit=recoverDaily(fit,d===1?'pemulihan':kind);}return arr};
data.fitness={threeDaysTraining:fitness(3,'latihan'),threeDaysRest:fitness(3,'istirahat'),sevenDaysTraining:fitness(7,'latihan'),twoDaysTraining:fitness(2,'latihan')};
assert.ok(data.fitness.threeDaysTraining.at(-1)>=85&&data.fitness.threeDaysTraining.at(-1)<100);
assert.equal(data.fitness.threeDaysRest.at(-1),100);
assert.equal(data.fitness.sevenDaysTraining.at(-1),100);
assert.ok(data.fitness.twoDaysTraining.at(-1)<80);

// Laga penuh: lawan yang cedera bukan diproses ulang dengan aturan cepat, pemain cadangan
// yang tak bermain tidak terkena cedera laga; laporan dan simpanan menyimpan hari kalender.
let l=simulateToUserMatch(createLeague(84777)),f=userFixture(l);
const mt=buildMatchTeams(l), st=createMatchState(mt.home,mt.away), hu=st.players.find(x=>x.teamId==='home'), aw=st.players.find(x=>x.teamId==='away');
const hurt={...st,tick:6000,players:st.players.map(x=>[hu.id,aw.id].includes(x.id)?{...x,injury:{tick:300,severity:'berat'}}:x)};
const report=matchReportFromState(hurt);
assert.equal(report.injuries.length,1);assert.equal(report.oppInjuries.length,1);
assert.throws(()=>completeWeek(l,1,0,null,{...report,oppInjuries:[{uid:'missing',severity:'ringan'}]}));
const now=roundDate(l.season,l.week), next=completeWeek(l,1,0,null,report);
const depleted={...l,clubs:l.clubs.map(c=>c.id!==l.userClubId?c:{...c,players:c.players.map((x,i)=>i<9?x:withAbsence(x,'cedera',4,'sedang',now))})};
const covered=coverShortSquads(depleted,true);
assert.equal(clubById(covered,l.userClubId).players.filter(isAvailable).length,11);
assert.equal(clubById(covered,l.userClubId).players.length,clubById(depleted,l.userClubId).players.length+2);
assert.ok(buildMatchTeams(covered).home.players.every(p=>isAvailable(clubById(covered,l.userClubId).players.find(x=>'home-'+x.uid===p.id))));
assert.equal(coverShortSquads(covered,true),covered);
const abs=(lg,c,uid)=>clubById(lg,c).players.find(x=>x.uid===uid).absence;
const opp=f.home===l.userClubId?f.away:f.home;
for(const [id,uid] of [[l.userClubId,hu.id.slice(5)],[opp,aw.id.slice(5)]]){
 const a=abs(next,id,uid);assert.equal(a.type,'cedera');assert.ok(a.untilDay>=now+29*DAY);
 assert.ok(a.days>=1&&a.weeks===Math.ceil(a.days/7));
 assert.deepEqual(abs(parseLeague(JSON.stringify(packLeague(next))),id,uid),a);
}
// 0% latihan pada jalur karier = tidak ada cedera latihan.
let career=withCareer(setTraining(createLeague(84213),{load:0}));
for(let i=0;i<60&&!seasonOver(career)&&!career.career.pending;i++){
 if(isMatchDay(career)){career=closeUserRound(career,1,0);continue;}
 const r=advanceDay(career);assert.ok(!r.events.some(e=>e.type==='cedera'&&e.detail.startsWith('latihan-')));career=r.league;
}
console.log('Regresi kesehatan: OK');
console.log(JSON.stringify(data,null,2));
if(process.argv.includes('--seasons')){
 let clubMatches=0, unavailable=0, roster=0, shortages=0, numSeasons=0, injured=0, invalid=0, minAvailable=99;
 for(let seed=7201;seed<=7210;seed++){
  let l=createLeague(seed);
  while(!seasonOver(l)){
   for(const f of l.calendar[l.week].fixtures??[])for(const id of [f.home,f.away]){
    const c=clubById(l,id);const available=c.players.filter(isAvailable).length;
    clubMatches++;roster+=c.players.length;unavailable+=c.players.length-available;minAvailable=Math.min(minAvailable,available);
    injured+=c.players.filter(p=>p.absence?.type==='cedera').length;
    if(available<11)shortages++;
    if(Object.values(effectiveLineup(c).lineup).some(uid=>!isAvailable(c.players.find(p=>p.uid===uid))))invalid++;
   }
   l=completeWeek(l,1,0);
  }
  numSeasons++;console.log('season',seed,'shortages',shortages);
 }
 console.log(JSON.stringify({numSeasons,clubMatches,unavailablePct:100*unavailable/roster,injuredPct:100*injured/roster,shortages,minAvailable,invalid}));
 assert.equal(shortages,0);assert.equal(invalid,0);
}
