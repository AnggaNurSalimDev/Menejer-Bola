// Regresi audit realisme: node scripts/check-realism.js [--calibrate]
import assert from 'node:assert/strict';
import { createDemoTeams } from '../src/engine/teams.js';
import { createSimulation } from '../src/engine/simulation.js';
import { createMatchState, validateMatchState } from '../src/engine/state.js';
import { applySubstitutions, queueSubstitution, substitutionErrors } from '../src/engine/substitution.js';
import { matchRatings, matchPlayerReports, bumpPlayerStat } from '../src/engine/playerStats.js';
import { createLeague, simulateToUserMatch, clubById, clubStrength, withAbsence, refreshAbsence, buildMatchTeams, matchReportFromState, completeWeek, seasonLine, migrateLeague, parseLeague, packLeague, quickResult } from '../src/engine/league.js';
import { roundDate } from '../src/engine/calendar.js';
import { createRng } from '../src/engine/rng.js';

const teams = createDemoTeams(111);
const DAY = 86400000;
const date = Date.UTC(2026, 7, 1);
let p = { absence: null };
p = withAbsence(p, 'cedera', 2, 'ringan', date);
p = withAbsence(p, 'skors', 2, 'merah', date);
p = refreshAbsence(p, date + 3 * DAY, false);
assert.equal(p.absence.weeks, 2);
assert.equal(p.absence.suspensionMatches, 2);
p = refreshAbsence(p, date + 7 * DAY, true);
assert.equal(p.absence.weeks, 1);
assert.equal(p.absence.suspensionMatches, 1);
p = refreshAbsence(p, date + 14 * DAY, false);
assert.equal(p.absence.type, 'skors');
assert.equal(p.absence.weeks, 1);
assert.equal(refreshAbsence(p, date + 21 * DAY, false).absence.weeks, 1);
assert.equal(refreshAbsence(p, date + 21 * DAY, true).absence, null);

let state = createMatchState(teams.home, teams.away);
state = { ...state, period: 'second', tick: 100, pauseElapsed: 0 };
const substitute = (s) => {
  const out = s.players.find((x) => x.teamId === 'home' && x.role !== 'GK' && !x.subbedOn);
  const incoming = s.teams.home.bench.find((x) => x.role !== 'GK');
  return applySubstitutions(queueSubstitution(s, 'home', out.id, incoming.id), s.tick + 1);
};
state = substitute(state);
assert.equal(state.teams.home.subWindowsUsed, 1);
state = substitute({ ...state, tick: 101, pauseElapsed: 1 }); // same window
assert.equal(state.teams.home.subWindowsUsed, 1);
state = substitute({ ...state, tick: 200, pauseElapsed: 0 });
state = substitute({ ...state, tick: 300, pauseElapsed: 0 });
assert.equal(state.teams.home.subWindowsUsed, 3);
let out = state.players.find((x) => x.teamId === 'home' && x.role !== 'GK' && !x.subbedOn);
let incoming = state.teams.home.bench.find((x) => x.role !== 'GK');
assert.ok(substitutionErrors({ ...state, tick: 400, pauseElapsed: 0 }, 'home', out.id, incoming.id).length);
assert.equal(substitutionErrors({ ...state, period: 'halftime' }, 'home', out.id, incoming.id).length, 0);
state = substitute({ ...state, tick: 400, period: 'halftime' });
assert.equal(state.teams.home.subWindowsUsed, 3);
assert.equal(state.teams.home.subsUsed, 5);

const sim = createSimulation(teams.home, teams.away, 123, { startSentOff: teams.home.players.slice(1, 6).map((x) => x.id) });
const ended = sim.getState();
assert.equal(ended.period, 'fulltime');
assert.deepEqual(ended.abandonment.resultGoals, { home: 0, away: 3 });
assert.deepEqual(ended.stats.goals, { home: 0, away: 0 });
assert.deepEqual(validateMatchState(ended), []);
assert.equal(sim.step(), ended);

let league = simulateToUserMatch(createLeague(7021));
const club = clubById(league, league.userClubId);
const day = roundDate(league.season, league.week);
const legacy = { ...league, version: 7, clubs: league.clubs.map((c) => c.id !== club.id ? c : { ...c, players: c.players.map((x, i) => i === 0 ? { ...x, absence: { type: 'cedera', weeks: 2, detail: 'ringan' } } : x) }) };
const migrated = migrateLeague(legacy);
assert.equal(migrated.version, 9);
assert.equal(clubById(migrated, club.id).players[0].absence.untilDay, day + 14 * DAY);
assert.ok(parseLeague(JSON.stringify(packLeague(migrated))));
const withoutGK = { ...league, clubs: league.clubs.map((c) => c.id !== club.id ? c : { ...c, players: c.players.map((x) => x.role === 'GK' ? withAbsence(x, 'cedera', 1, 'ringan', day) : x) }) };
const mt = buildMatchTeams(withoutGK);
const keeper = mt.home.players.find((x) => x.role === 'GK');
for (const key of ['refleks','penempatan','tangkapan']) assert.equal(keeper.stats[key], 4);
assert.ok(createSimulation(mt.home, mt.away, 1));

const match = buildMatchTeams(league);
const st = createMatchState(match.home, match.away);
const scorer = st.players.find((x) => x.teamId === 'home' && x.role !== 'GK');
const brief = { ...st, tick: 1000, players: st.players.map((x) => x.id === scorer.id ? { ...x, subbedOn: 970 } : x), pstats: { [scorer.id]: bumpPlayerStat(undefined, 'goal') } };
assert.equal(matchRatings(brief)[scorer.id], undefined);
assert.equal(matchPlayerReports(brief)[scorer.id].rating, null);
let report = matchReportFromState(brief);
assert.equal(report.players.find((x) => x.uid === scorer.id.slice(5)).goals, 1);
league = completeWeek(league, 1, 0, null, report);
let line = seasonLine(league, scorer.id.slice(5));
assert.equal(line.goals, 1);
assert.equal(line.apps, 1);
assert.equal(line.rating, null);
console.log('Regresi realisme: OK (absen, skors, jendela pergantian, penghentian, save v7, kiper, statistik).');

if (process.argv.includes('--calibrate')) {
  // 20 seed di luar audit awal; susunan yang sama untuk model lama dan baru.
  // Menguji kondisi awal musim, bukan klaim bahwa seluruh jalur liga identik.
  const poisson = (rng, lambda) => { let k = 0, p = 1; do { k++; p *= rng.next(); } while (p > Math.exp(-lambda) && k <= 9); return Math.min(9, k - 1); };
  const bins = {};
  const add = (tier, model, h, a) => {
    const k = tier + ':' + model;
    const b = bins[k] ??= { n: 0, goals: 0, homeWins: 0, draws: 0, awayWins: 0, goalless: 0, margin3: 0 };
    b.n++; b.goals += h+a; b.homeWins += +(h>a); b.draws += +(h===a); b.awayWins += +(h<a); b.goalless += +(h+a===0); b.margin3 += +(Math.abs(h-a)>=3);
  };
  for(let seed=7201; seed<=7220; seed++) {
    const l = createLeague(seed);
    const rngOld = createRng(seed+10), rngNew = createRng(seed+10);
    for (const tier of [1,2,3]) {
      const clubs = l.clubs.filter((c) => c.tier === tier);
      const strengths = new Map(clubs.map(c => [c.id,clubStrength(c)]));
      for (const h of clubs) for (const a of clubs) if (h !== a) {
        const diff = strengths.get(h.id)-strengths.get(a.id);
        add(tier, 'lama', poisson(rngOld,1.05*Math.exp(.21*diff)*1.1), poisson(rngOld,1.05*Math.exp(-.21*diff)));
        const r = quickResult(h,a,rngNew); add(tier, 'baru',r.home,r.away);
      }
    }
  }
  console.log(JSON.stringify(bins, null, 2));
}

if (process.argv.includes('--matches')) {
  let games = 0, maxWindows = 0, maxSubs = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const t = createDemoTeams(2026 + seed * 31);
    const match = createSimulation(t.home, t.away, seed);
    let s = match.getState();
    for (let i = 0; s.period !== 'fulltime' && i < 30000; i++) {
      s = s.period === 'halftime' ? match.startSecondHalf() : match.step();
      for (const team of Object.values(s.teams)) {
        assert.ok(team.subWindowsUsed <= 3 && team.subsUsed <= 5);
        maxWindows = Math.max(maxWindows, team.subWindowsUsed);
        maxSubs = Math.max(maxSubs, team.subsUsed);
      }
    }
    assert.equal(s.period, 'fulltime');
    assert.deepEqual(validateMatchState(s), []);
    games++;
  }
  console.log(JSON.stringify({ games, maxWindows, maxSubs }));
}
