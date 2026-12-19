// Reproducible full-engine match audit. node scripts/audit-match.js [all|tune|holdout|verify|confirm|venue]
// Independent seeds: tune selects parameters; holdout is not used to tune.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createDemoTeams } from '../src/engine/teams.js';
import { createSimulation } from '../src/engine/simulation.js';
import { validateMatchState } from '../src/engine/state.js';
import { matchPlayerReports } from '../src/engine/playerStats.js';

function play(j) {
  const {group, seed, teamSeed, homeQuality=12, awayQuality=12, press, venueTeamId=null}=j;
  // Same formation & philosophy to isolate quality/tactics, varied independently seeded players.
  const teams=createDemoTeams(teamSeed,{homeQuality,awayQuality,homePhilosophy:'seimbang',awayPhilosophy:'seimbang',homeFormation:'4-4-2',awayFormation:'4-4-2'});
  const sim=createSimulation(teams.home,teams.away,seed,{aiTeams:[],venueTeamId});
  if(press) sim.setTactics('home',{outOfPossession:{press}});
  let s=sim.getState(), steps=0;
  while(s.period!=='fulltime'&&steps<30000){s=s.period==='halftime'?sim.startSecondHalf():sim.step();steps++;}
  if(s.period!=='fulltime'||validateMatchState(s).length)throw Error('invalid match: '+JSON.stringify(j)+' '+validateMatchState(s).join('; '));
  const stats=s.stats, paired=(k,sub)=>['home','away'].map(id=>sub?stats[k][id][sub]:stats[k][id]);
  const reports=Object.values(matchPlayerReports(s));
  const energy=['home','away'].map(team=>{const ps=reports.filter(p=>p.teamId===team&&p.role!=='GK'&&p.minutes>=90);return ps.length?ps.reduce((a,p)=>a+p.energy,0)/ps.length:null;});
  const row={...j,steps,goals:paired('goals'),shots:paired('shots','total'),onTarget:paired('shots','onTarget'),passes:paired('passes','attempted'),passesDone:paired('passes','completed'),possession:paired('possessionTicks'),tackles:paired('tackles','attempted'),tacklesWon:paired('tackles','won'),fouls:paired('fouls'),yellows:paired('yellows'),reds:paired('reds'),corners:paired('corners','taken'),penalties:paired('penalties','awarded'),offside:paired('offsides'),blocks:paired('blocks'),saves:paired('saves','caught').map((v,i)=>v+paired('saves','parried')[i]),longShots:paired('longShots','shots'),longGoals:paired('longShots','goals'),energy,subs:paired('subs'),abandoned:!!s.abandonment};
  return row;
}
if(!isMainThread) {
  for(const j of workerData)parentPort.postMessage(play(j));
} else {
  const mode=process.argv[2]??'all';
  const selected=(g)=>mode===g||(mode==='all'&&['tune','holdout'].includes(g));
  const jobs=[];
  for (const [phase,offset,n] of [['tune',31000,24],['holdout',41000,32],['verify',61000,40],['confirm',71000,40]]) {
    if(!selected(phase))continue;
    for(let i=0;i<n;i++)jobs.push({group:phase+'-equal',seed:offset+i,teamSeed:offset+100+i*17});
    for(let i=0;i<16;i++)jobs.push({group:phase+'-moderate',seed:offset+1000+i,teamSeed:offset+200+i*17,homeQuality:i%2?13:11,awayQuality:i%2?11:13,strong:i%2?0:1});
    for(let i=0;i<8;i++)jobs.push({group:phase+'-large',seed:offset+2000+i,teamSeed:offset+350+i*17,homeQuality:i%2?15:9,awayQuality:i%2?9:15,strong:i%2?0:1});
    for(let i=0;i<6;i++)for(const press of ['rendah','tinggi'])jobs.push({group:phase+'-press-'+press,seed:offset+3000+i,teamSeed:offset+450+i*17,press});
  }
  if(mode==='venue')for(let i=0;i<24;i++)for(const venueTeamId of ['home','away'])jobs.push({group:'venue-'+venueTeamId,seed:51000+i,teamSeed:51100+i*17,venueTeamId});
  if(!jobs.length)throw Error('unknown mode '+mode);
  // Worker count optional; each output line is one full match.
  const n=Math.min(Number(process.env.MATCH_WORKERS??6),jobs.length);
  const workers=Array.from({length:n},(_,i)=>new Worker(new URL(import.meta.url),{workerData:jobs.filter((_,j)=>j%n===i)}));
  await Promise.all(workers.map(w=>new Promise((resolve,reject)=>{w.on('message',r=>console.log(JSON.stringify(r)));w.on('error',reject);w.on('exit',n=>n===0?resolve():reject(Error('worker exit '+n)));})));
}
