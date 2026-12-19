// Snapshot PR #8; run on baseline before editing production code.
import { createRng } from '../src/engine/rng.js';
import { injuryChance,rollSeverity,injuryWeeks } from '../src/engine/injury.js';
import { CAREER } from '../src/engine/career.js';
import { LEAGUE,carriedFit } from '../src/engine/league.js';
import { recoverDaily } from '../src/engine/development.js';
import { HALF_TICKS } from '../src/engine/constants.js';
if (CAREER.trainingInjury !== 0.002 || LEAGUE.aiMatch.injury !== 0.2) throw Error("Jalankan script ini pada commit baseline PR #8 (094c305), bukan versi sesudah kalibrasi.");
const rng=createRng(72613), n=200000;
let p=1;
for(let i=0;i<2*HALF_TICKS;i++) p*=1-injuryChance({condition:{energy:1-.68*i/(2*HALF_TICKS)}});
let injuries=0,training=0,ai=0,sum=0,short=0,severe=0,max=0;
for(let i=0;i<n;i++){
 injuries+=Number(rng.chance(1-p));training+=Number(rng.chance(CAREER.trainingInjury)); ai+=Number(rng.chance(LEAGUE.aiMatch.injury)); 
 const d=7*injuryWeeks(rollSeverity(rng),rng);sum+=d;short+=+(d<=7);severe+=+(d>28);max=Math.max(max,d);
}
const fitness=(interval,kind,cost=.68)=>{let fit=100,arr=[];for(let m=0;m<12;m++){arr.push(fit);fit=carriedFit(fit,Math.max(0,fit/100-cost));for(let d=1;d<interval;d++)fit=recoverDaily(fit,d===1?'pemulihan':kind);}return arr};
console.log(JSON.stringify({samples:n,matchPlayer1000h:injuries/n*1000/1.5,matchExpected22:(1-p)*22,training1000h:training/n*1000/1.5,aiMatch1000h:ai/n*1000/16.5,meanDays:sum/n,shortPct:100*short/n,severePct:100*severe/n,maxDays:max,fitness:{threeDaysTraining:fitness(3,'latihan'),threeDaysRest:fitness(3,'istirahat'),sevenDaysTraining:fitness(7,'latihan')}},null,2));
