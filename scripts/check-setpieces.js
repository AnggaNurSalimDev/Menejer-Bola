import assert from 'node:assert/strict';
import { createDemoTeams } from '../src/engine/teams.js';
import { createSimulation, goalLineCrossing } from '../src/engine/simulation.js';
import { PITCH } from '../src/engine/pitch.js';
import { isDogso, foulChance, boxAttemptScale } from '../src/engine/fouls.js';
import { validateMatchState } from '../src/engine/state.js';

const mid=PITCH.width/2, len=PITCH.length;
assert.ok(goalLineCrossing({x:0,y:mid},{x:-1,y:mid}).u===0);
assert.equal(goalLineCrossing({x:len,y:mid},{x:len+1,y:mid}).u,0);
assert.equal(goalLineCrossing({x:1,y:mid},{x:0,y:mid}),null);
assert.equal(goalLineCrossing({x:0,y:mid},{x:1,y:mid}),null);

const demo=createDemoTeams(2026,{homeQuality:12,awayQuality:12});
const m=createSimulation(demo.home,demo.away,42,{aiTeams:[],injuries:false});
const initial=m.getState();
let a=initial.players.find(p=>p.teamId==='home'&&p.role!=='GK');
let d=initial.players.find(p=>p.teamId==='away'&&p.role!=='GK');
a={...a,x:len-23,y:mid,vx:4,vy:0,attacksRight:true};
d={...d,x:a.x-1,y:mid,attacksRight:false};
assert.equal(isDogso(d,a,[a,d],false,true),true);
assert.equal(isDogso(d,{...a,vx:-4},[a,d],false,true),false);
assert.equal(isDogso(d,{...a,y:mid+20},[a,d],false,true),false);
assert.equal(isDogso(d,a,[a,d],true,true),false);
assert.ok(boxAttemptScale(d)<1);
const ctx={won:false,fromBehind:false,trailingLate:false,inOwnBox:false};
assert.ok(foulChance(d,{...ctx,inOwnBox:true})<foulChance(d,ctx));

function fixture(seed){
  const sim=createSimulation(demo.home,demo.away,seed,{aiTeams:[],injuries:false});
  const st=sim.getState();
  st.pauseTicks=0;st.pauseReason=null;st.pauseElapsed=0;st.incident=null;
  return {sim,st};
}
for(const scheme of ['campur','tiangDekat','tiangJauh','pendek']){
  const {sim}=fixture(43);
  sim.setTactics('home',{corner:scheme});
  const st=sim.getState();
  st.pauseTicks=0;st.pauseReason=null;
  const taker=st.players.find(p=>p.teamId==='home'&&p.role!=='GK');
  const mate=st.players.find(p=>p.teamId==='home'&&p.id!==taker.id&&p.role!=='GK');
  st.players=st.players.map(p=>p.id===taker.id?{...p,x:len-0.6,y:0.6,vx:0,vy:0,task:'hold'}:
    p.id===mate.id?{...p,x:len-3,y:10,vx:0,vy:0}:p);
  st.ball={...st.ball,x:len-0.6,y:0.6,ownerId:taker.id,restartKind:null,restartTeamId:null,setPieceKind:'corner',lastTouchTeamId:'home',heldTicks:0,holdTarget:8};
  st.stats.corners.home.taken=1;
  let s=st;
  for(let i=0;i<20&&s.ball.setPieceKind==='corner';i++)s=sim.step();
  assert.equal(s.ball.setPieceKind,null,scheme+' did not release');
  assert.equal(s.teams.home.cornerAt,s.tick,scheme+' phase must start on the kick');
  assert.equal(s.stats.crosses.home.attempted,scheme==='pendek'?0:1,scheme+' crossing');
  assert.equal(s.stats.passes.home.attempted,scheme==='pendek'?1:0,scheme+' short pass');
  assert.deepEqual(validateMatchState(s),[]);
}
// A real aerial free kick may be stopped by a defender in the wall, before reaching the keeper.
{
  const {sim,st}=fixture(44);
  const blocker=st.players.find(p=>p.teamId==='away'&&p.role!=='GK');
  const shooter=st.players.find(p=>p.teamId==='home'&&p.role!=='GK');
  st.players=st.players.map(p=>p.id===blocker.id?{...p,x:len-10,y:mid,vx:0,vy:0}:p);
  st.ball={...st.ball,x:len-12,y:mid,vx:20,vy:0,z:1.5,vz:0,ownerId:null,kickerId:shooter.id,kickCooldown:4,
    restartKind:null,restartTeamId:null,setPieceKind:null,shotKind:'freeKick',shotTeamId:'home',lastTouchTeamId:'home'};
  st.stats.shots.home.total=1;st.stats.freeKicks.home.awarded=1;st.stats.freeKicks.home.shots=1;
  const s=sim.step();
  assert.equal(s.stats.blocks.away,1);
  assert.equal(s.ball.lastTouchTeamId,'away');
  assert.equal(s.ball.shotTeamId,null);
  assert.deepEqual(validateMatchState(s),[]);
}
// Defender obtains possession: a subsequent attacking goal is no longer credited to an old corner.
{
  const {sim,st}=fixture(45);
  const carrier=st.players.find(p=>p.teamId==='away'&&p.role!=='GK');
  st.teams.home.cornerAt=0;
  st.stats.corners.home.taken=1;
  st.ball={...st.ball,x:carrier.x,y:carrier.y,vx:0,vy:0,restartKind:null,restartTeamId:null,
    ownerId:null,kickCooldown:0,lastTouchTeamId:'home'};
  const s=sim.step();
  assert.equal(s.ball.ownerId,carrier.id);
  assert.equal(s.teams.home.cornerAt,null);
  assert.deepEqual(validateMatchState(s),[]);
}
console.log('OK — goal line, DOGSO, box caution, 4 corner schemes, wall block, corner phase termination');
