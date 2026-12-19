import {createSimulation} from '../src/engine/simulation.js';
import {createDemoTeams} from '../src/engine/teams.js';
import {matchPlayerReports} from '../src/engine/playerStats.js';
import {matchInjuries} from '../src/engine/injury.js';
import {carriedFit} from '../src/engine/league.js';
let matches=[];
for(let i=0;i<8;i++){
 const t=createDemoTeams(8103+i*71), m=createSimulation(t.home,t.away,8105+i*17);
 let s=m.getState();
 for(let j=0;s.period!=='fulltime'&&j<30000;j++) s=s.period==='halftime'?m.startSecondHalf():m.step();
 if(s.period!=='fulltime')throw Error('not fulltime');
 let rs=Object.values(matchPlayerReports(s));
 let full=rs.filter(p=>p.role!=='GK'&&p.minutes>=90);
 let a={seed:i,injuries:matchInjuries(s).length,exposure:rs.reduce((a,p)=>a+p.minutes/60,0),endEnergy:full.reduce((a,p)=>a+p.energy,0)/full.length,carriedFit:full.reduce((a,p)=>a+carriedFit(100,p.energy),0)/full.length,full:full.length};
 matches.push(a);console.log(JSON.stringify(a));
}
console.log(JSON.stringify({matches,totalInjuries:matches.reduce((a,b)=>a+b.injuries,0),totalExposure:matches.reduce((a,b)=>a+b.exposure,0),energy:matches.reduce((a,b)=>a+b.endEnergy*b.full,0)/matches.reduce((a,b)=>a+b.full,0),carriedFit:matches.reduce((a,b)=>a+b.carriedFit*b.full,0)/matches.reduce((a,b)=>a+b.full,0)}));
