// Regresi ekonomi/kontrak: node scripts/check-economy.js [--simulate]
import assert from 'node:assert/strict';
import { createLeague, clubById, userClub, clubIncome, financeSummary, roundFinance, offseasonFinance, completeWeek,
  newSeason, seasonOver, userFixture, quickResult, buyPlayer, sellPlayer, salePrice, playerValue,
  contractOfferSeasons, contractMonthsRemaining, renewContract, wageFor, renewWage, setStarter, overall,
  packLeague, parseLeague, leagueErrors } from '../src/engine/league.js';
import { createRng } from '../src/engine/rng.js';
import { roundDate, COMP } from '../src/engine/calendar.js';

const cents = (x) => Math.round(x * 10) / 10;
let l = createLeague(8101);
const original = userClub(l);
assert.equal(l.income, clubIncome(original));
assert.equal(l.income, clubIncome({ ...original, players: original.players.map(p => ({ ...p, contract: { ...p.contract, wage: p.contract.wage * 2 } })) }));
assert.equal(financeSummary(l).net, cents(l.income - financeSummary(l).wages - financeSummary(l).operations));

const legacy = { ...l, version: 8, budget: 275.3, income: 44.4 };
const restored = parseLeague(JSON.stringify(packLeague(legacy)));
assert.equal(restored.version, 9);
assert.equal(restored.budget, 275.3);
assert.equal(restored.income, clubIncome(original));
assert.deepEqual(userClub(restored).players.map(p=>p.contract), original.players.map(p=>p.contract));
assert.equal(restored.lastFinance, null);

const young = { ...l.market.players[0], uid: 'test', age: 19 };
const old = { ...young, age: 34 };
assert.ok(contractOfferSeasons(l, young) >= contractOfferSeasons(l, old));
assert.equal(wageFor(young), wageFor(old)); // skill sama, prospek nilai jual berbeda
for (const age of [17,19,25,34]) {
  const p = { ...young, age };
  for (const week of [0,20,40,61]) {
    const at = { ...l, week };
    const n = contractOfferSeasons(at,p);
    assert.ok(n >= 1 && n <= (age < 18 ? 3 : 4));
    assert.ok(contractMonthsRemaining(at,n) >= 6);
  }
}

const bought = buyPlayer(l, l.market.players.slice().sort((a,b)=>playerValue(a)-playerValue(b))[0].uid);
assert.equal(bought.error, null);
const signing = userClub(bought.league).players.at(-1);
assert.equal(signing.contract.seasons, contractOfferSeasons(l,l.market.players.find(p=>signing.uid.endsWith(p.uid))));
assert.equal(bought.league.income, l.income);
const nearExpiry = {...signing, contract:{...signing.contract,seasons:1}};
assert.ok(salePrice({...l,week:61},nearExpiry) < salePrice(l,nearExpiry));
const sold = sellPlayer(bought.league, signing.uid);
assert.equal(sold.error,null);
assert.equal(sold.league.budget, cents(bought.league.budget+salePrice(bought.league,signing)));
assert.ok(sold.league.budget < l.budget);
const short = original.players.find(p=>p.contract.seasons===1);
const renewed = renewContract(l,short.uid,3);
assert.equal(renewed.error,null);
assert.equal(renewed.league.income,l.income);

// Kebijakan konservatif tidak selalu untung: komitmen gaji besar benar-benar dapat membuat defisit.
const overspent = { ...l, budget: 0.1, clubs: l.clubs.map(c => c.id !== l.userClubId ? c : { ...c, players: c.players.map(p => ({ ...p, contract: { ...p.contract, wage: p.contract.wage * 10 } })) }) };
const deficit = completeWeek(overspent,0,0);
assert.ok(deficit.budget < 0);
assert.ok(buyPlayer(deficit,deficit.market.players[0].uid).error);
assert.ok(parseLeague(JSON.stringify(packLeague(deficit))));
const b0 = l.budget;
let totalDays = 0, home=0, cash=0, prizes=0;
let seenIdle=false, seenAway=false, seenHome=false;
while (!seasonOver(l)) {
  const f = userFixture(l);
  const before = l;
  const expected = roundFinance(l);
  l=completeWeek(l,0,0);
  const row=l.lastFinance;
  totalDays+=row.days; cash+=row.net; prizes+=row.prize;
  assert.equal(row.days, expected.days);
  assert.equal(row.fixed,expected.fixed); assert.equal(row.wages,expected.wages);
  assert.equal(row.operations,expected.operations); assert.equal(row.matchday,expected.matchday);
  assert.equal(l.budget,cents(before.budget+row.net));
  assert.equal(row.net,cents(row.fixed+row.matchday+row.prize-row.wages-row.operations));
  if(!f) {seenIdle=true;assert.equal(row.matchday,0);}
  else if(f.away===l.userClubId) {seenAway=true;assert.equal(row.matchday,0);}
  else if(before.calendar[before.week].comp===COMP.liga) {seenHome=true;assert.ok(row.matchday>0);home++;}
}
assert.ok(seenIdle && seenAway && seenHome); assert.equal(home,19);
const end = l, next = newSeason(l);
const off = next.lastFinance;
totalDays+=off.days; cash+=off.net;
assert.equal(totalDays,(roundDate(end.season+1,0)-roundDate(end.season,0))/86400000);
assert.equal(off.matchday,0); assert.ok(off.wages>0 && off.operations>0);
assert.equal(next.budget,cents(end.budget+off.net));
assert.ok(Math.abs(b0+cash-next.budget)<0.051);
assert.deepEqual(leagueErrors(next),[]);
assert.ok(parseLeague(JSON.stringify(packLeague(next))));
const keeperExpiry = { ...end, clubs: end.clubs.map(c => c.id !== end.userClubId ? c : { ...c, players: c.players.map(p => p.role !== 'GK' ? p : { ...p, contract: { ...p.contract, seasons: 1 } }) }) };
const afterKeeperExpiry = newSeason(keeperExpiry);
assert.ok(userClub(afterKeeperExpiry).players.some(p => p.role==='GK'));
assert.deepEqual(leagueErrors(afterKeeperExpiry),[]);
console.log('Regresi ekonomi: OK (pencatatan kalender/setahun, kandang, tandang, idle, offseason, kontrak, transaksi, migrasi).');

if(process.argv.includes('--simulate')) {
  // 6 klub (dua per kasta), 5 seed, 5 musim per kebijakan (bawaan). Tidak mengklaim perilaku manusia.
  // Strategi aktif: perpanjang pemain layak dengan batas payroll; beli satu calon peningkatan per musim jika mampu,
  // jadikan starter peran sama, jual cadangan terlemah. Strategi pasif tidak melakukan transaksi apa pun.
  const ids = ['persada','naga-surabaya','banteng-banjarmasin','badak-pontianak','petir-purwokerto','putra-kediri'];
  const start = Number(process.env.SEED_START ?? 8201);
  const count = Number(process.env.SEED_COUNT ?? 5);
  const seasons = Number(process.env.SEASONS ?? 5);
  for (const id of ids) for(let seed=start;seed<start+count;seed++) for(const mode of ['passive','active']) {
    let g=createLeague(seed,{clubId:id});
    const rng=createRng(seed+100000);
    for(let year=1;year<=seasons;year++) {
      const opening=g.budget;
      let income=0,wages=0,operations=0,prize=0,buys=0,sales=0,renewals=0,min=g.budget;
      const tier=userClub(g).tier;
      const startWage=financeSummary(g).wages, startIncome=g.income;
      const quality=()=>userClub(g).players.reduce((s,p)=>s+overall(p),0)/userClub(g).players.length;
      const q0=quality();
      if(mode==='active') {
        const expiring=userClub(g).players.filter(p=>p.contract.seasons===1&&p.age<33).sort((a,b)=>overall(b)-overall(a));
        for(const p of expiring) {
          const f=financeSummary(g);
          if(f.net-(renewWage(p)-p.contract.wage)<0.15)continue;
          const r=renewContract(g,p.uid,p.age<=23?3:2);
          if(!r.error){g=r.league;renewals++;}
        }
        const c=userClub(g);const xi=new Set(Object.values(c.lineup));
        const starter=c.players.filter(p=>xi.has(p.uid)).sort((a,b)=>overall(a)-overall(b));
        const candidate=g.market.players.map(p=>({p,old:starter.find(x=>x.role===p.role)})).filter(({p,old})=>old&&overall(p)>overall(old)+0.5&&playerValue(p)<=g.budget-15&&financeSummary(g).net-wageFor(p)>=0.15).sort((a,b)=>(overall(b.p)-overall(b.old))-(overall(a.p)-overall(a.old)))[0];
        if(candidate) {
          const r=buyPlayer(g,candidate.p.uid);
          if(!r.error) {
            g=r.league;buys++;
            const uid=userClub(g).players.at(-1).uid;
            const number=Number(Object.entries(c.lineup).find(([,u])=>u===candidate.old.uid)[0]);
            g=setStarter(g,number,uid);
            const now=userClub(g);const on=new Set(Object.values(now.lineup));
            const spare=now.players.filter(p=>!on.has(p.uid)&&p.role!=='GK').sort((a,b)=>overall(a)-overall(b))[0];
            if(spare){const z=sellPlayer(g,spare.uid);if(!z.error){g=z.league;sales++;}}
          }
        }
      }
      const collect=(row)=>{income+=row.fixed+row.matchday;wages+=row.wages;operations+=row.operations;prize+=row.prize;};
      while(!seasonOver(g)) {
        const f=userFixture(g); let mine=0,opp=0;
        if(f){const r=quickResult(clubById(g,f.home),clubById(g,f.away),rng);[mine,opp]=f.home===id?[r.home,r.away]:[r.away,r.home];}
        g=completeWeek(g,mine,opp);collect(g.lastFinance);min=Math.min(min,g.budget);
      }
      const q1=quality();g=newSeason(g);collect(g.lastFinance);min=Math.min(min,g.budget);
      assert.deepEqual(leagueErrors(g),[]);
      console.log(JSON.stringify({id,seed,mode,year,tier,nextTier:userClub(g).tier,opening,budget:g.budget,min,income,wages,operations,prize,buys,sales,renewals,startWage,startIncome,q0,q1}));
    }
  }
}

if (process.argv.includes('--contracts')) {
  // Sampel roster awal 20 seed × lima tanggal penandatanganan hipotetis.
  // Tidak menyatakan data kontrak awal sebagai durasi kontrak baru.
  const bins = {};
  for (let seed = 8301; seed <= 8320; seed++) {
    const g = createLeague(seed);
    for (const p of g.clubs.flatMap(c => c.players)) {
      const band = p.age < 18 ? '<18' : p.age <= 23 ? '18-23' : p.age <= 29 ? '24-29' : '30+';
      const row = bins[band] ??= { count: 0, oldMonths: 0, newMonths: 0, initialSeasons: 0 };
      for (const week of [0, 15, 30, 45, 61]) {
        const at = { ...g, week };
        row.count++;
        row.oldMonths += contractMonthsRemaining(at, 2);
        row.newMonths += contractMonthsRemaining(at, contractOfferSeasons(at, p));
        row.initialSeasons += p.contract.seasons;
      }
    }
  }
  console.log(JSON.stringify(Object.fromEntries(Object.entries(bins).map(([band, r]) => [band, {
    count: r.count, oldMonths: r.oldMonths / r.count, newMonths: r.newMonths / r.count, initialSeasons: r.initialSeasons / r.count
  }])), null, 2));
}
