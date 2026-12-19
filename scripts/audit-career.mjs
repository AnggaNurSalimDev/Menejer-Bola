// Fast league longitudinal audit; real league engine, user scores from quickResult.
// CLI seed seasons. No transfers or renewals on purpose; not a human playing strategy.
import {createLeague, userClub, userFixture, clubById, quickResult, completeWeek, seasonOver, newSeason, standings, leagueErrors, wageBill, overall, playerValue, effectiveLineup, buyPlayer, sellPlayer, renewContract, packLeague, unpackLeague, LEAGUE} from '../src/engine/league.js';
import {roundDate,COMP} from '../src/engine/calendar.js';
import {createRng} from '../src/engine/rng.js';
const seed=Number(process.argv[2]??1), seasons=Number(process.argv[3]??10);
let l=createLeague(seed), rng=createRng(seed+98001);
const mean=a=>a.reduce((s,x)=>s+x,0)/Math.max(1,a.length);
const hist=()=>({matches:0,goals:0,homeWins:0,draws:0,awayWins:0,goalless:0,margin3:0,homeGoals:0,awayGoals:0});
function add(o,r){let h=r.home,a=r.away;o.matches++;o.goals+=h+a;o.homeGoals+=h;o.awayGoals+=a;o.homeWins+=+(h>a);o.draws+=+(h===a);o.awayWins+=+(h<a);o.goalless+=+(h+a===0);o.margin3+=+(Math.abs(h-a)>=3);}
function snapshot(l){return {budget:l.budget,income:l.income,wage:wageBill(userClub(l)),size:userClub(l).players.length,tier:userClub(l).tier,quality:mean(userClub(l).players.map(overall)),worldQuality:mean(l.clubs.flatMap(c=>c.players.map(overall))),worldAge:mean(l.clubs.flatMap(c=>c.players.map(p=>p.age))),worldValue:mean(l.clubs.flatMap(c=>c.players.map(playerValue)))};}
for(let season=1;season<=seasons;season++){
  const initial=snapshot(l); const bins={1:hist(),2:hist(),3:hist()},fixtures={};const dates={};let errors=[],unavailable=0,slots=0,missingGK=0,rounds=0,emptyRoundIncome=0,negativeBudgetRounds=0;
  const rosterStart=new Map(l.clubs.flatMap(c=>c.players.map(p=>[p.uid,{age:p.age,quality:overall(p),contract:p.contract.seasons}])));
  let wageround=0,incomeRound=0,financialResidual=0;const absNew={cedera:0,sakit:0,skors:0,izin:0};
  const initialContracts={};const ageContracts={};
  for(const c of l.clubs)for(const p of c.players){initialContracts[p.contract.seasons]=(initialContracts[p.contract.seasons]??0)+1;const k=p.age<=23?'under24':p.age<=29?'24-29':'30+';const a=ageContracts[k]??={n:0,seasons:0};a.n++;a.seasons+=p.contract.seasons;}
  while(!seasonOver(l)){
    const f=userFixture(l),w=l.week,r=l.calendar[w];
    const prev=l, u=userClub(l), selected=effectiveLineup(u,l.userFormation).lineup;
    const ids=Object.values(selected); slots+=ids.length;unavailable+=ids.filter(uid=>u.players.find(p=>p.uid===uid)?.absence).length; missingGK+= +(u.players.find(p=>p.uid===selected[1])?.role!=='GK');
    const sc=f?quickResult(clubById(l,f.home),clubById(l,f.away),rng):{home:0,away:0};
    l=completeWeek(l,f?.home===l.userClubId?sc.home:sc.away,f?.home===l.userClubId?sc.away:sc.home);
    const ug=userClub(l), wage=wageBill(ug);wageround+=wage;incomeRound+=l.income; if(!f)emptyRoundIncome+=l.budget-prev.budget;
    if(l.budget<0)negativeBudgetRounds++;
    if(!f||r.comp===COMP.liga) financialResidual+=Math.abs(l.budget-prev.budget-prev.income+wage);
    for(const c of l.clubs){const old=new Map(clubById(prev,c.id).players.map(p=>[p.uid,p]));for(const p of c.players){if(p.absence&&(!old.get(p.uid)?.absence||old.get(p.uid)?.absence?.type!==p.absence.type||p.absence.weeks>(old.get(p.uid)?.absence?.weeks??0)))absNew[p.absence.type]++;}}
    for(const q of l.calendar[w].fixtures??[]){if(!q.result)continue;for(const id of [q.home,q.away]){(dates[id]??=[]).push(roundDate(season,w));}
      if(r.comp===COMP.liga){add(bins[q.tier],q.result);(fixtures[q.tier]??=[]).push(q);}}
    rounds++;
  }
  for(const t of [1,2,3]){const fs=fixtures[t]??[],table=standings(l,t),keys=new Set(fs.map(f=>f.home+'|'+f.away));
    if(fs.length!==380||keys.size!==380||table.some(x=>x.p!==38||x.pts!==3*x.w+x.d))errors.push('fixture/table '+t);}
  let gaps={twoOrLess:0,three:0,fourFive:0,sixOrMore:0,total:0};
  for(const d of Object.values(dates)){d.sort((a,b)=>a-b);for(let i=1;i<d.length;i++){let diff=(d[i]-d[i-1])/86400000;gaps.total++;gaps[diff<=2?'twoOrLess':diff===3?'three':diff<=5?'fourFive':'sixOrMore']++;}}
  const final=snapshot(l), tierBefore=userClub(l).tier; const next=newSeason(l);
  const remain=new Set(next.clubs.flatMap(c=>c.players.map(p=>p.uid)));
  const gone=[...rosterStart].filter(([uid])=>!remain.has(uid));const newcomers=next.clubs.flatMap(c=>c.players).filter(p=>!rosterStart.has(p.uid));
  const movement=Object.fromEntries([1,2,3].map(t=>[t,l.clubs.filter(c=>c.tier===t&&clubById(next,c.id).tier!==t).length]));
  const validation=leagueErrors(next);if(validation.length)errors.push(...validation);
  // Pack/unpack serialization real API: compare selected key invariants.
  if(season===1||season===seasons){const restored=unpackLeague(packLeague(next));if(restored.budget!==next.budget||restored.season!==next.season||restored.clubs.length!==60)errors.push('save/load');}
  process.stdout.write(JSON.stringify({seed,season,rounds,initial,final,next:snapshot(next),bins,gaps,initialContracts,ageContracts,absNew,unavailable,slots,missingGK,emptyRoundIncome,negativeBudgetRounds,wageround,incomeRound,financialResidual,ageExit:gone.map(([,p])=>p.age),newcomerAge:newcomers.map(p=>p.age),newcomerQuality:newcomers.map(overall),movement,tierBefore,errors})+'\n');
  l=next;
}
