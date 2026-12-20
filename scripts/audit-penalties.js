// Controlled fixture: set up an awarded penalty in engine state, then let normal physics resolve it.
// Tests the kick itself, not the rate of awards in normal matches; no production test override.
import { createDemoTeams } from '../src/engine/teams.js';
import { createSimulation, penaltyBall, penaltyTargets } from '../src/engine/simulation.js';
import { validateMatchState } from '../src/engine/state.js';
const start=Number(process.argv[2]??141000), count=Number(process.argv[3]??400);
const outcomes={goal:0,save:0,miss:0,other:0};
for(let i=0;i<count;i++){
  const teams=createDemoTeams(start+900+i*7,{homeQuality:12,awayQuality:12});
  const m=createSimulation(teams.home,teams.away,start+i,{aiTeams:[],injuries:false});
  const s=m.getState(),id=i%2?'home':'away';
  const targets=penaltyTargets(s.players,id,s.teams);
  s.players=s.players.map(p=>({...p,...targets.get(p.id),target:targets.get(p.id),vx:0,vy:0,task:'shape'}));
  s.ball=penaltyBall(s.ball,id,s.teams);
  // The pause has settled all players; resume exactly at the stationary restart.
  s.pauseTicks=0;s.pauseReason=null;s.pauseElapsed=0;s.incident=null;
  s.stats.penalties[id].awarded=1;
  let x=s, kicked=false, done=false;
  for(let t=0;t<180;t++){
    x=m.step();
    if(x.ball.shotKind==='penalty')kicked=true;
    if(x.stats.penalties[id].scored){outcomes.goal++;done=true;break;}
    if(kicked&&x.ball.shotKind!=='penalty'){
      const saves=Object.values(x.stats.saves).reduce((a,b)=>a+b.caught+b.parried,0);
      outcomes[saves?'save':x.ball.restartKind?'miss':'other']++;done=true;break;
    }
  }
  if(!kicked||!done)throw Error('penalty did not resolve '+(start+i));
  const errors=validateMatchState(x);
  if(errors.length)throw Error('invariant '+errors.join('; '));
}
console.log(JSON.stringify({start,count,outcomes,conversion:outcomes.goal/count}));
