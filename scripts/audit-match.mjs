// Tahap 2: audit tanpa mengubah engine. CLI: node scripts/audit-match.mjs scenario start count
import { createDemoTeams } from '../src/engine/teams.js';
import { createSimulation } from '../src/engine/simulation.js';
import { validateMatchState } from '../src/engine/state.js';
import { matchInjuries } from '../src/engine/injury.js';
import { matchRatings } from '../src/engine/playerStats.js';
import { quickResult, clubStrength, carriedFit } from '../src/engine/league.js';
import { createRng } from '../src/engine/rng.js';
import { templateBase } from '../src/engine/tacticTemplates.js';
const [scenario='equal',start='1',count='20'] = process.argv.slice(2);
const n=Number(count), offset=Number(start);
if(!Number.isInteger(n)||n<1||!Number.isInteger(offset)||offset<1) throw Error('invalid seed range');
const mean = a => a.length ? a.reduce((s,x)=>s+x,0)/a.length : null;
const all=(s,k)=>[...s.players,...(s.subbedOff??[]),...(s.sentOff??[])].filter(p=>p.teamId===k);
const uniq=ps=>[...new Map(ps.map(p=>[p.id,p])).values()];
const toClub=t=>({id:t.id,style:'seimbang',players:[...t.players,...t.bench].map(p=>({...p,uid:p.id,fit:100,absence:null})),lineup:Object.fromEntries(t.players.map(p=>[p.number,p.id]))});
for(let seed=offset;seed<offset+n;seed++){
  const strongHome = seed%2===0;
  let h=12,a=12;
  if(scenario==='gap2'||scenario==='gap6'){const gap=scenario==='gap2'?1:3; h=12+(strongHome?gap:-gap);a=12+(strongHome?-gap:gap);}
  // Tim tetap identik per seed untuk skenario paired; tiap seed meroll roster baru.
  const teamSeed=2026+seed*31;
  const style = scenario==='mirror' ? {homePhilosophy:'seimbang',awayPhilosophy:'seimbang',homeFormation:'4-4-2',awayFormation:'4-4-2'} : scenario==='swapstyle' ? {homePhilosophy:'cepat',awayPhilosophy:'fisik',homeFormation:'4-3-3',awayFormation:'4-4-2'} : {};
  const tm=createDemoTeams(teamSeed,{homeQuality:h,awayQuality:a,...style});
  const startEnergy=Object.fromEntries([...tm.home.players,...tm.home.bench].map(p=>[p.id,scenario==='tired'?0.65:1]));
  const sim=createSimulation(tm.home,tm.away,seed,{startEnergy});
  if(['lowblock','press','wing'].includes(scenario)){
    const key={lowblock:'blokRendah',press:'gegenpress',wing:'sayap'}[scenario];
    sim.setTactics('home',templateBase(key));
  }
  let s=sim.getState(),steps=0, playerTicks=0, minPlayers=11, maxPlayers=11, maxSubs=0;
  const firstHalfStart=s.players.map(p=>p.id);
  const update=()=>{const old=s;s=sim.step();steps++;
    if(s.periodTick>old.periodTick){
      const h=old.players.filter(p=>p.teamId==='home').length,a=old.players.length-h;
      playerTicks+=h+a;minPlayers=Math.min(minPlayers,h,a);maxPlayers=Math.max(maxPlayers,h,a);
    }
    if(steps>30000)throw Error('match stalled '+seed);
    maxSubs=Math.max(maxSubs,...Object.values(s.stats.subs));
  };
  while(s.period==='first')update();
  const halfGoals={...s.stats.goals};s=sim.startSecondHalf();
  while(s.period==='second')update();
  const st=s.stats, ratings=matchRatings(s);
  const players=Object.fromEntries(['home','away'].map(k=>{
    const pp=uniq(all(s,k));const starters=pp.filter(p=>firstHalfStart.includes(p.id)&&p.role!=='GK');const finishers=starters.filter(p=>s.players.some(q=>q.id===p.id));
    const sg=pp.reduce((n,p)=>n+(s.pstats?.[p.id]?.goals??0),0);
    return [k,{endEnergy:mean(finishers.map(p=>p.condition.energy)),endFit:mean(finishers.map(p=>carriedFit(k==='home'&&scenario==='tired'?65:100,p.condition.energy))),fullOutfield:finishers.length,playerGoals:sg,goalMismatch:st.goals[k]-sg,rating:mean(Object.values(ratings).filter(r=>r.teamId===k).map(r=>r.rating)),ratedAt10:Object.values(ratings).filter(r=>r.teamId===k&&r.rating===10).length,rated:Object.values(ratings).filter(r=>r.teamId===k).length}];
  }));
  const cH=toClub(tm.home),cA=toClub(tm.away),qr=quickResult(cH,cA,createRng(seed));
  process.stdout.write(JSON.stringify({scenario,seed,teamSeed,h,a,strongHome,steps,playerTicks,stats:st,halfGoals,players,injuries:matchInjuries(s),minPlayers,maxPlayers,maxSubs,stateErrors:validateMatchState(s),quick:qr,strength:[clubStrength(cH),clubStrength(cA)]})+'\n');
}
