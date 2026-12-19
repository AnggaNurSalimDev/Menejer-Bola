// Full engine, reproducible scenarios. Run from parent checkout before tuning.
// node scripts/audit-balance.js tune|holdout|all|diverse
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createDemoTeams } from '../src/engine/teams.js';
import { createSimulation } from '../src/engine/simulation.js';
import { validateMatchState } from '../src/engine/state.js';
import { matchPlayerReports } from '../src/engine/playerStats.js';
import { PITCH } from '../src/engine/pitch.js';
const ids=['home','away'];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const bins=()=>Object.fromEntries(['short','medium','long','pressured','unpressured','forward','other'].map(k=>[k,{attempted:0,completed:0}]));
function play(j) {
  const {group,seed,teamSeed,homeQuality=12,awayQuality=12,homeTactics,awayTactics}=j;
  const teams=createDemoTeams(teamSeed,{homeQuality,awayQuality,homePhilosophy:j.homePhilosophy??'seimbang',awayPhilosophy:j.awayPhilosophy??'seimbang',homeFormation:j.homeFormation??'4-4-2',awayFormation:j.awayFormation??'4-4-2'});
  const sim=createSimulation(teams.home,teams.away,seed,{aiTeams:[],venueTeamId:null});
  if(homeTactics)sim.setTactics('home',homeTactics);
  if(awayTactics)sim.setTactics('away',awayTactics);
  let s=sim.getState(),steps=0, pending=null,lastOwner=null, highAt=[-Infinity,-Infinity];
  const statsBins=[bins(),bins()], highRegains=[0,0], highRegainShots=[0,0], pressTicks=[0,0], defendTicks=[0,0], forwardPass=[0,0], attemptsObserved=[0,0];
  while(s.period!=='fulltime'&&steps<30000) {
    const before=s;s=before.period==='halftime'?sim.startSecondHalf():sim.step();steps++;
    if(steps%250===0){const e=validateMatchState(s);if(e.length)throw Error('invalid midmatch '+JSON.stringify(j)+' '+e.join('; '));}
    if(s.period!==before.period||s.pauseReason){lastOwner=null;highAt=[-Infinity,-Infinity];}
    const owner=s.ball.ownerId?s.players.find(p=>p.id===s.ball.ownerId):null;
    if(owner&&!s.pauseReason) {
      const i=ids.indexOf(owner.teamId);
      if(lastOwner&&lastOwner!==owner.teamId){
        highAt=[-Infinity,-Infinity];
        const progress=owner.attacksRight?owner.x:PITCH.length-owner.x;
        if(progress>=PITCH.length-40){highRegains[i]++;highAt[i]=steps;}
      }
      lastOwner=owner.teamId;
      if(steps%10===0){
        defendTicks[1-i]++;
        pressTicks[1-i]+=s.players.filter(p=>p.teamId!==owner.teamId&&['press','counter'].includes(p.task)).length;
      }
    }
    const finish=(rec,ok)=>{if(rec&&ok)for(const k of rec.keys)statsBins[rec.i][k].completed++};
    const started=ids.findIndex(id=>s.stats.passes[id].attempted>before.stats.passes[id].attempted);
    if(pending && (started>=0||s.ball.passTeamId!==ids[pending.i]||s.ball.kickerId!==pending.kicker||s.period!==before.period)){
      finish(pending,s.stats.passes[ids[pending.i]].completed>before.stats.passes[ids[pending.i]].completed);pending=null;
    }
    if(started>=0){
      const id=ids[started],holder=before.players.find(p=>p.id===before.ball.ownerId), target=s.players.find(p=>p.id===s.ball.passTargetId);
      if(holder&&target){
        const d=dist(before.ball,target);
        const pressure=before.players.some(p=>p.teamId!==id&&dist(p,holder)<3);
        const f=(target.x-before.ball.x)*(holder.attacksRight?1:-1)>3;
        const keys=[d<15?'short':d<30?'medium':'long',pressure?'pressured':'unpressured',f?'forward':'other'];
        for(const k of keys)statsBins[started][k].attempted++;
        attemptsObserved[started]++;if(f)forwardPass[started]++;
        pending={i:started,keys,kicker:holder.id};
        if(s.ball.passTeamId!==id){finish(pending,s.stats.passes[id].completed>before.stats.passes[id].completed);pending=null;}
      }
    }
    for(let i=0;i<2;i++)if(s.stats.shots[ids[i]].total>before.stats.shots[ids[i]].total&&steps-highAt[i]<=50){highRegainShots[i]++;highAt[i]=-Infinity;}
  }
  if(s.period!=='fulltime'||validateMatchState(s).length)throw Error('invalid match '+JSON.stringify(j));
  const st=s.stats, pair=(k,sub)=>ids.map(id=>sub?st[k][id][sub]:st[k][id]);
  const reports=Object.values(matchPlayerReports(s));
  const energy=ids.map(id=>{const a=reports.filter(p=>p.teamId===id&&p.role!=='GK'&&p.minutes>=90);return a.length?a.reduce((t,p)=>t+p.energy,0)/a.length:null;});
  return {...j,steps,goals:pair('goals'),shots:pair('shots','total'),onTarget:pair('shots','onTarget'),passes:pair('passes','attempted'),done:pair('passes','completed'),possession:pair('possessionTicks'),tackles:pair('tackles','attempted'),won:pair('tackles','won'),fouls:pair('fouls'),corners:pair('corners','taken'),longBalls:pair('longBalls','attempted'),overTop:pair('overTop','attempted'),energy,highRegains,highRegainShots,pressTicks,defendTicks,forwardPass,attemptsObserved,bins:statsBins,abandoned:!!s.abandonment};
}
if(!isMainThread){for(const j of workerData)parentPort.postMessage(play(j));}
else {
  const jobs=[], mode=process.argv[2]??'all';
  for(const [phase,offset,n] of [['tune',81000,24],['holdout',91000,40],['confirm',101000,40]]){
    if(mode!==phase&&!(mode==='all'&&phase!=='confirm'))continue;
    for(let i=0;i<n;i++)jobs.push({group:phase+'-equal',seed:offset+i,teamSeed:offset+100+i*29});
    for(const [label,h,l,count] of [['moderate',13,11,phase==='tune'?24:32],['large',15,9,phase==='tune'?12:16]]){
      for(let i=0;i<count;i++)jobs.push({group:phase+'-'+label,seed:offset+(label==='moderate'?1000:2000)+i,teamSeed:offset+200+i*31,homeQuality:i%2?h:l,awayQuality:i%2?l:h,strong:i%2?0:1});
    }
    for(const [label,variants,awayTactics] of [
      ['press',[['low',{outOfPossession:{press:'rendah'}}],['high',{outOfPossession:{press:'tinggi'}}]],null],
      ['passing',[['short',{inPossession:{passing:'pendek'}}],['direct',{inPossession:{passing:'langsung'}}]],null],
      ['line',[['low',{outOfPossession:{line:'rendah'}}],['high',{outOfPossession:{line:'tinggi'}}]],{inPossession:{passing:'langsung'},onWin:'seranganBalik'}],
    ])for(let i=0;i<(phase==='tune'?8:12);i++)for(const [name,homeTactics] of variants)jobs.push({group:phase+'-'+label+'-'+name,seed:offset+3000+['press','passing','line'].indexOf(label)*100+i,teamSeed:offset+500+i*37,homeTactics,awayTactics});
  }
  if(mode==='diverse') {
    const combos=[['4-4-2','4-3-3','fisik','cepat'],['4-2-3-1','3-5-2','seimbang','fisik'],['5-4-1','4-3-3','fisik','cepat'],['3-4-3','4-5-1','cepat','seimbang']];
    for(let i=0;i<40;i++){
      const [homeFormation,awayFormation,homePhilosophy,awayPhilosophy]=combos[i%combos.length];
      jobs.push({group:'diverse-equal',seed:111000+i,teamSeed:111100+i*29,homeFormation,awayFormation,homePhilosophy,awayPhilosophy});
    }
  }
  if(!jobs.length)throw Error('invalid mode');
  const n=Math.min(Number(process.env.MATCH_WORKERS??6),jobs.length);
  await Promise.all(Array.from({length:n},(_,i)=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData:jobs.filter((_,j)=>j%n===i)});
    w.on('message',r=>console.log(JSON.stringify(r)));w.on('error',reject);w.on('exit',n=>n===0?resolve():reject(Error('worker exit '+n)));
  })));
}
