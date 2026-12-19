// Track substitution windows outside half-time; same engine/default AI for both teams.
import {createDemoTeams} from '../src/engine/teams.js';
import {createSimulation} from '../src/engine/simulation.js';
for(let seed=1;seed<=20;seed++){
 const t=createDemoTeams(2026+31*seed);
 const sim=createSimulation(t.home,t.away,seed);let s=sim.getState(),wins={home:0,away:0},half={home:0,away:0},steps=0;
 const step=()=>{if(++steps>30000)throw Error('stalled');const old=s.stats.subs;s=sim.step();for(const k of ['home','away'])if(s.stats.subs[k]>old[k])wins[k]++;};
 while(s.period==='first')step();
 const prev=s.stats.subs;s=sim.startSecondHalf();for(const k of ['home','away'])half[k]=s.stats.subs[k]-prev[k];
 while(s.period==='second')step();
 console.log(JSON.stringify({seed,windows:wins,half,subs:s.stats.subs}));
}
