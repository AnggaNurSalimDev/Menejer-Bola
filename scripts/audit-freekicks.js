// Controlled, settled free-kick fixture. Only uses ordinary engine step/physics.
import { createDemoTeams } from '../src/engine/teams.js';
import { createSimulation, freeKickPauseTargets, freeKickSettleTargets } from '../src/engine/simulation.js';
import { PITCH } from '../src/engine/pitch.js';
import { validateMatchState } from '../src/engine/state.js';
const start=Number(process.argv[2]??191000),count=Number(process.argv[3]??400);
const outcomes={goal:0,save:0,block:0,miss:0,other:0,noShot:0},bands={};
for(let i=0;i<count;i++){
  const teams=createDemoTeams(start+700+i*7,{homeQuality:12,awayQuality:12});
  const m=createSimulation(teams.home,teams.away,start+i,{aiTeams:[],injuries:false});
  const id=i%2?'home':'away',other=id==='home'?'away':'home';
  m.setTactics(id,{freeKick:'tembak'});
  const s=m.getState(),ar=s.teams[id].attacksRight,depth=[19,23,27][Math.floor(i/2)%3],side=[-6,0,6][Math.floor(i/6)%3];
  const spot={x:ar?PITCH.length-depth:depth,y:PITCH.width/2+side};
  const taker=s.players.filter(p=>p.teamId===id&&p.role!=='GK').sort((a,b)=>b.skills.finishing-a.skills.finishing||a.id.localeCompare(b.id))[0];
  s.ball={...s.ball,...spot,vx:0,vy:0,ownerId:null,restartTeamId:id,restartKind:'freeKick',setPieceKind:null,lastTouchTeamId:other};
  const targets=freeKickSettleTargets(s.players,s.ball,taker.id,s.teams);
  const pause=freeKickPauseTargets(s.players,s.ball,taker.id,s.teams);
  s.players=s.players.map(p=>{const target=p.id===taker.id?pause.targets.get(p.id):pause.wall.get(p.id)??targets.get(p.id)??pause.targets.get(p.id);return {...p,...target,target,vx:0,vy:0,task:'shape'};});
  s.pauseTicks=0;s.pauseReason=null;s.pauseElapsed=0;s.incident=null;s.stats.freeKicks[id].awarded=1;
  let x=s,result='noShot',kicked=false;
  for(let t=0;t<160;t++){
    x=m.step();
    if(x.stats.freeKicks[id].shots)kicked=true;
    if(x.stats.freeKicks[id].goals){result='goal';break;}
    if(kicked&&x.ball.shotKind!=='freeKick'){
      const saves=Object.values(x.stats.saves).reduce((a,b)=>a+b.caught+b.parried,0);
      const blocks=Object.values(x.stats.blocks).reduce((a,b)=>a+b,0);
      result=saves?'save':blocks?'block':x.ball.restartKind?'miss':'other';break;
    }
    if(!kicked&&t>45&&x.ball.setPieceKind!== 'freeKick'&&x.ball.restartKind!=='freeKick')break;
  }
  const errors=validateMatchState(x);if(errors.length)throw Error('fixture '+(start+i)+': '+errors.join('; '));
  outcomes[result]++;(bands[depth]??={goal:0,save:0,block:0,miss:0,other:0,noShot:0})[result]++;
}
console.log(JSON.stringify({start,count,outcomes,bands}));
