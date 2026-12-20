// Reproducible full-match audit. Run unchanged against the parent tree before tuning.
// node scripts/audit-refinement.js tune|holdout|all
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createDemoTeams } from '../src/engine/teams.js';
import { createSimulation } from '../src/engine/simulation.js';
import { validateMatchState } from '../src/engine/state.js';
import { matchPlayerReports } from '../src/engine/playerStats.js';
const ids = ['home','away'];
const simple = ['goals','fouls','foulsUnseen','advantages','yellows','secondYellows','reds','straightReds','dissentYellows','scuffleYellows','offsides','blocks','aerialsWon','clearances','injuries'];
const objects = ['tackles','corners','freeKicks','penalties','saves','passes','shots','crosses'];
function play(j) {
  const teams=createDemoTeams(j.teamSeed,{homeQuality:j.homeQuality??12,awayQuality:j.awayQuality??12,homeFormation:j.homeFormation??'4-4-2',awayFormation:j.awayFormation??'4-4-2',homePhilosophy:j.homePhilosophy??'seimbang',awayPhilosophy:j.awayPhilosophy??'seimbang'});
  const sim=createSimulation(teams.home,teams.away,j.seed,{aiTeams:[],venueTeamId:null});
  if(j.weakBlock)sim.setTactics(ids[1-j.strong],{outOfPossession:{press:'rendah',line:'rendah'},inPossession:{passing:'langsung'},onWin:'seranganBalik'});
  let s=sim.getState(),steps=0;
  const cornerSources={},restartCounts={},penaltyShots=[0,0],foulSpots=[0,0],foulWhistles=[0,0];
  let lastSource='other';
  while(s.period!=='fulltime'&&steps<30000){
    const b=s;s=b.period==='halftime'?sim.startSecondHalf():sim.step();steps++;
    if(steps%250===0){const e=validateMatchState(s);if(e.length)throw Error(JSON.stringify(j)+' '+e.join('; '));}
    if(ids.some(id=>s.stats.saves[id].parried>b.stats.saves[id].parried))lastSource='parry';
    else if(ids.some(id=>s.stats.blocks[id]>b.stats.blocks[id]))lastSource='block';
    else if(s.ball.lastTouchTeamId!==b.ball.lastTouchTeamId||s.ball.ownerId)lastSource='other';
    if(s.ball.restartKind && s.ball.restartTeamId && (s.ball.restartKind!==b.ball.restartKind||s.stats.outOfPlay>b.stats.outOfPlay)){
      const k=s.ball.restartKind;restartCounts[k]=(restartCounts[k]??0)+1;
      if(k==='corner')cornerSources[lastSource]=(cornerSources[lastSource]??0)+1;
      lastSource='other';
    }
    if(s.ball.shotKind==='penalty'&&b.ball.setPieceKind==='penalty'&&s.ball.shotTeamId)penaltyShots[ids.indexOf(s.ball.shotTeamId)]++;
    for(let i=0;i<2;i++)if(s.whistle?.kind==='foul'&&s.whistle?.teamId===ids[i]&&s.whistle.tick!==b.whistle?.tick){
      foulWhistles[i]++;if(s.whistle.penalty)foulSpots[i]++;
    }
  }
  const err=validateMatchState(s);if(s.period!=='fulltime'||err.length)throw Error(JSON.stringify(j)+' '+err.join('; '));
  const st=s.stats, data={...j,steps,abandoned:!!s.abandonment,cornerSources,restartCounts,penaltyShots,foulWhistles,foulSpots};
  for(const k of [...simple,...objects])data[k]=ids.map(id=>st[k][id]);
  const reports=Object.values(matchPlayerReports(s));
  data.energy=ids.map(id=>{const a=reports.filter(p=>p.teamId===id&&p.role!=='GK'&&p.minutes>=90);return a.length?a.reduce((t,p)=>t+p.energy,0)/a.length:null;});
  return data;
}
if(!isMainThread){for(const j of workerData)parentPort.postMessage(play(j));}
else{
  const mode=process.argv[2]??'all',jobs=[];
  for(const [phase,offset,equal,moderate,large,pairs] of [['tune',171000,24,20,24,6],['holdout',181000,40,24,48,8]]){
    if(mode!==phase&&mode!=='all')continue;
    const variants=[{}, {},{homeFormation:'4-3-3',awayFormation:'4-2-3-1',homePhilosophy:'fisik',awayPhilosophy:'cepat'},{homeFormation:'3-5-2',awayFormation:'5-4-1',homePhilosophy:'cepat',awayPhilosophy:'fisik'}];
    for(let i=0;i<equal;i++)jobs.push({group:phase+'-equal',seed:offset+i,teamSeed:offset+100+i*29,...variants[i%4]});
    for(const [label,high,low,count] of [['moderate',13,11,moderate],['large',15,9,large]]){
      for(let i=0;i<count;i++)jobs.push({group:phase+'-'+label,seed:offset+(label==='moderate'?1000:2000)+i,teamSeed:offset+200+i*31,homeQuality:i%2?high:low,awayQuality:i%2?low:high,strong:i%2?0:1,...variants[Math.floor(i/2)%4]});
    }
    for(let i=0;i<pairs;i++)for(const weakBlock of [false,true])jobs.push({group:phase+'-weak-'+(weakBlock?'block':'neutral'),seed:offset+3000+i,teamSeed:offset+400+i*37,homeQuality:i%2?15:9,awayQuality:i%2?9:15,strong:i%2?0:1,weakBlock});
  }
  if(!jobs.length)throw Error('invalid mode');
  const n=Math.min(Number(process.env.MATCH_WORKERS??8),jobs.length);
  await Promise.all(Array.from({length:n},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:jobs.filter((_,j)=>j%n===i)});
    w.on('message',r=>console.log(JSON.stringify(r)));w.on('error',reject);w.on('exit',n=>n===0?resolve():reject(Error('worker exit '+n)));
  })));
}
