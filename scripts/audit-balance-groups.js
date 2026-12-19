// Separate paired check for user-defined groups (same opportunity denominator as check-engine).
// node scripts/audit-balance-groups.js [start-seed=1] [count=12]
import {createDemoTeams} from '../src/engine/teams.js';
import {createSimulation} from '../src/engine/simulation.js';
import {validateMatchState} from '../src/engine/state.js';
import {ZONES,zoneWeights,toTeamFrame} from '../src/engine/tactics.js';
import {activeGroup} from '../src/engine/groups.js';
const start=Number(process.argv[2]??1), count=Number(process.argv[3]??12);
const results=[];
for(let seed=start;seed<start+count;seed++){
  const teams=createDemoTeams(2026,{});
  for(const enabled of [false,true]){
    const sim=createSimulation(teams.home,teams.away,seed,{aiTeams:['away']});
    let st=sim.getState();
    const id=n=>st.players.find(p=>p.teamId==='home'&&p.number===n).id;
    const groups=ZONES.map((zone,i)=>({id:'g'+i,zone,memberIds:[[3,5,6],[2,4,8],[3,11,6,10],[2,7,8,9]][i].map(id)}));
    if(enabled)st=sim.setTactics('home',{groups});
    let eligible=0,matched=0;
    while(st.period==='first'){
      const before=st;st=sim.step();
      if(st.tick%60===0&&validateMatchState(st).length)throw Error('invalid group state');
      if(!before.ball.ownerId||st.ball.ownerId!==null||!st.ball.passTargetId)continue;
      const holder=before.players.find(p=>p.id===before.ball.ownerId);
      if(holder?.teamId!=='home')continue;
      const w=zoneWeights(toTeamFrame(before.ball,before.teams.home.attacksRight));
      const zone=Object.entries(w).sort((a,b)=>b[1]-a[1])[0][0];
      const group=activeGroup(groups,zone,holder.id);
      if(group){eligible++;matched+=+group.memberIds.includes(st.ball.passTargetId);}
    }
    results.push({seed,enabled,eligible,matched});
  }
}
console.log(JSON.stringify(results));
