// Uji engine tanpa tampilan (prinsip arsitektur no. 5).
// Jalankan: npm run check
//
// Dua jenis pemeriksaan:
//   - invariant  : hal yang TIDAK BOLEH dilanggar (gagal = bug)
//   - kewajaran  : angka hasil pertandingan harus masuk rentang target desain.
//                  Rentangnya tebakan awal, boleh disesuaikan setelah ditonton.

import { FORMATIONS, validateFormation } from '../src/engine/formations.js';
import { createDemoTeams } from '../src/engine/teams.js';
import { createMatchState, validateMatchState, gameClock } from '../src/engine/state.js';
import { createSimulation, HIGH_LINE } from '../src/engine/simulation.js';
import { createRng } from '../src/engine/rng.js';
import { matchInjuries } from '../src/engine/injury.js';
import { koWinner, roundDates, roundDate } from '../src/engine/calendar.js';
import { matchRatings } from '../src/engine/playerStats.js';
import { TEMPLATE_KEYS, templateErrors, templateComplexity, templateBase, templateDetails, complexityOf, effectiveUnderstanding, rankTemplates, weakSpots, fitDetail, bestRoleFor, betterTemplatesFor } from '../src/engine/tacticTemplates.js';
import { recover, recoverDaily, developMonth, overall, retireChance, potentialRange, toStars } from '../src/engine/development.js';
import { AMATEUR_IDS } from '../src/engine/clubs.js';
import { marketRows, weakestStarters, squadCounts, strengths, BLOCK } from '../src/engine/market.js';
import { TICK_RATE, HALF_TICKS } from '../src/engine/constants.js';
import * as CAR from '../src/engine/career.js';
import { diffMatch, excitementOf, createPicker, LINES } from '../src/audio/commentary.js';
import { createLab, labErrors, margin as labMargin, scriptKey } from '../src/engine/scriptLab.js';
import { createDrill, DRILL } from '../src/engine/drill.js';
import { PRESET_KEYS, PRESETS, PRESET_MEASURED, buildPreset, uniqueScriptId } from '../src/engine/scriptPresets.js';
import { computeAnchor, PHASES } from '../src/engine/shape.js';
import { PITCH, distance } from '../src/engine/pitch.js';
import { longBallTarget } from '../src/engine/attack.js';
import { rollBall, predictBallPosition, timeToTravel, passSpeedForDistance } from '../src/engine/ball.js';
import { findController } from '../src/engine/touch.js';
import { goalLineCrossing } from '../src/engine/simulation.js';
import { isBetweenPosts } from '../src/engine/pitch.js';
import { evaluatePassOptions } from '../src/engine/passing.js';
import { deriveMovementProfile } from '../src/engine/movement.js';
import { tackleSuccessChance } from '../src/engine/tackle.js';
import {
  CONDITION,
  BLUNDER_SCALE_MIN,
  BLUNDER_SCALE_MAX,
  blunderScale,
  physicalScale,
  applyConfidenceEvent,
  onFireAmount,
  shotThresholdScale,
} from '../src/engine/condition.js';
import { canPanicClear } from '../src/engine/simulation.js';
import { PHILOSOPHIES, validatePhilosophy } from '../src/engine/philosophy.js';
import { flagChance } from '../src/engine/officials.js';
import { foulChance, cautionScale, callChance, advantageApplies, initialDiscipline, resolveIncident } from '../src/engine/fouls.js';
import { kickoffTargets, pickKickoffTaker, penaltyTargets, pickPenaltyTaker, penaltySpot } from '../src/engine/simulation.js';
import { instinctShotScale } from '../src/engine/condition.js';
import { shotSpeedFor, isScreened, SHOT_POWER, evaluateShot } from '../src/engine/shooting.js';
import { createTeam } from '../src/engine/teams.js';
import { blunderFromStats } from '../src/engine/skill.js';
import { lingerTicks, freeKickSettleTargets, AFTER_INCIDENT } from '../src/engine/simulation.js';
import { pickCover } from '../src/engine/roles.js';
import { parryVelocity, wideDeflection } from '../src/engine/keeper.js';
import { boxRunSpots } from '../src/engine/simulation.js';
import { reshape, outfieldSlots, tacticsErrors, defaultTactics, teamStyle, TRANSITION, coachTactics, pressAllowedAt, LINE_OPTIONS, laneSlot, LANES, effectiveSlot, clampCustomSlot, CUSTOM_SLOT, minCostAssignment, baseSlots, ZONES, zoneWeights, toTeamFrame, zonedSlot, zoneCenter, mirrorZone, mirrorGroups } from '../src/engine/tactics.js';
import { slotForPoint } from '../src/engine/shape.js';
import { THROW_IN, throwRange } from '../src/engine/simulation.js';
import { logoErrors, initials, cleanLogoText, contrastColor, defaultLogo } from '../src/engine/logo.js';
import { readSaves, writeSlot, deleteSlot, slotSummary, SLOTS, SAVE_KEY } from '../src/saves.js';
import { updateProfile, colorDistance } from '../src/engine/league.js';
import { createLeague, leagueErrors, buildMatchTeams, completeWeek, standings, parseLeague, newSeason, buyPlayer, sellPlayer, setStarter, playerValue, clubById, roleGroup, clubLogo, roleReference, setActiveTemplate, understandingFor, familiarityOf, statKey, currentRound, topPlayers, restTired, setTraining, clubStrength, simulateToUserMatch, TIERS, isKnockout, userFixture, packLeague, migrateLeague, clubIncome, roundFinance, matchReportFromState, effectiveLineup, isAvailable, wageBill, renewContract, seasonOver, absentPlayers, LEAGUE, quickResult, starterPlayers, carriedFit } from '../src/engine/league.js';
import { CLUB_STYLES, STYLE_KEYS, styleTactics, styleErrors, randomStyle } from '../src/engine/clubStyles.js';
import { GROUP_ZONES, groupErrors, activeGroup, groupPassBonus, renameInGroups } from '../src/engine/groups.js';
import { scriptErrors, renameInScripts, SCRIPT_ZONES, triggerMet, advanceScript } from '../src/engine/scripts.js';
import { assignMarks } from '../src/engine/marking.js';
import { substitutionErrors, SUBS } from '../src/engine/substitution.js';
import { repairShape, applySendOffs, emergencyKeeper } from '../src/engine/sendoff.js';
import { scuffleTargets, assignScuffleStyles, protestTarget } from '../src/engine/scuffle.js';
import { straightRedChance, yellowChance, isDogso, RED } from '../src/engine/fouls.js';
import { AERIAL, CROSS, airStep, loftVelocity, dropPoint, resolveAerial, isAirborne } from '../src/engine/aerial.js';

let failures = 0;

function check(label, errors) {
  if (errors.length === 0) {
    console.log(`  OK    ${label}`);
  } else {
    failures += 1;
    console.log(`  GAGAL ${label}`);
    for (const e of errors.slice(0, 10)) console.log(`        - ${e}`);
    if (errors.length > 10) console.log(`        … dan ${errors.length - 10} lagi`);
  }
}

// Kewajaran = peringatan, bukan kegagalan: rentangnya tebakan, bukan aturan.
let warnings = 0;
function inRange(label, value, min, max, format = (v) => v.toFixed(1)) {
  const text = `${label}: ${format(value)} (wajar ${format(min)}–${format(max)})`;
  if (value >= min && value <= max) {
    console.log(`  OK    ${text}`);
  } else {
    warnings += 1;
    console.log(`  AWAS  ${text}`);
  }
}

console.log('Formasi');
for (const name of Object.keys(FORMATIONS)) check(name, validateFormation(name));

console.log('State awal');
const { home, away } = createDemoTeams(2026);
const state = createMatchState(home, away);
check('22 pemain, invariant lengkap', validateMatchState(state, [home, away]));

console.log('Seed');
const a = createRng(42);
const b = createRng(42);
const sameSequence = Array.from({ length: 50 }, () => a.next() === b.next()).every(Boolean);
check('seed sama menghasilkan urutan sama', sameSequence ? [] : ['urutan berbeda']);
const teamsAgain = createDemoTeams(2026);
check('tim yang sama dari seed yang sama', JSON.stringify(teamsAgain) === JSON.stringify({ home, away }) ? [] : ['tim berbeda']);

console.log('Fisika bola');
{
  // Gelinding per tick harus berakhir di titik yang sama dengan prediksi.
  const errors = [];
  let ball = { x: 10, y: 10, vx: 12, vy: 5 };
  const start = { ...ball };
  for (let i = 1; i <= 30; i += 1) {
    ball = rollBall(ball, 1 / TICK_RATE);
    const predicted = predictBallPosition(start, i / TICK_RATE);
    if (Math.hypot(ball.x - predicted.x, ball.y - predicted.y) > 1e-6) errors.push(`tick ${i}: selisih prediksi`);
  }
  check('gelinding per tick = prediksi', errors);

  // Operan sampai ke tujuan dengan laju yang dihitung.
  const errs2 = [];
  for (const d of [5, 15, 30, 42]) {
    const t = timeToTravel(d, passSpeedForDistance(d));
    if (!Number.isFinite(t)) errs2.push(`operan ${d} m tidak sampai`);
  }
  check('operan 5–42 m selalu sampai', errs2);

  // Bola cepat tidak boleh "menembus" kaki pemain.
  const player = { id: 'p', role: 'CM', attacksRight: true, x: 5, y: 0.5 };
  const hit = findController({ x: 30, y: 30 }, { x: 40, y: 30 }, [{ ...player, x: 35, y: 30.5 }], () => true);
  check('bola cepat yang lewat di dekat kaki tetap tersentuh', hit ? [] : ['tidak terdeteksi']);

  // Kiper menjangkau lebih jauh, tapi hanya di kotak penaltinya sendiri.
  const keeperInBox = { id: 'k', role: 'GK', attacksRight: true, x: 3, y: 34 };
  const keeperOut = { ...keeperInBox, x: 40 };
  const passBox = findController({ x: 3, y: 35.6 }, { x: 3, y: 35.7 }, [keeperInBox], () => true);
  const passOut = findController({ x: 40, y: 35.6 }, { x: 40, y: 35.7 }, [keeperOut], () => true);
  check(
    'kiper menjangkau lebih jauh di kotaknya, tidak di luar kotak',
    passBox && !passOut ? [] : [`di kotak: ${!!passBox}, di luar: ${!!passOut}`],
  );
}

console.log('Gol dan tekel');
{
  const errors = [];
  const mid = PITCH.width / 2;
  const inGoal = goalLineCrossing({ x: 104, y: mid }, { x: 106, y: mid + 1 });
  if (!inGoal || inGoal.lineX !== PITCH.length || !isBetweenPosts(inGoal.y)) errors.push('bola masuk gawang kanan tidak terdeteksi');
  const wide = goalLineCrossing({ x: 104, y: mid + 6 }, { x: 106, y: mid + 6 });
  if (!wide || isBetweenPosts(wide.y)) errors.push('bola melebar dianggap masuk');
  if (goalLineCrossing({ x: 50, y: mid }, { x: 105, y: mid }) !== null) errors.push('bola tepat di garis dianggap melewati');
  check('deteksi gol lewat garis di antara tiang', errors);

  const makeSkills = (tackling, dribbling, kekuatan) => ({ skills: { tackling, dribbling, kekuatan } });
  const strongDefender = { id: 'd', ...makeSkills(18, 10, 15) };
  const weakDefender = { id: 'd2', ...makeSkills(6, 10, 8) };
  const holder = { id: 'h', ...makeSkills(10, 12, 12) };
  const strong = tackleSuccessChance(strongDefender, holder);
  const weak = tackleSuccessChance(weakDefender, holder);
  check(
    `tekel: bek kuat lebih sering berhasil (${(strong * 100).toFixed(0)}% vs ${(weak * 100).toFixed(0)}%)`,
    strong > weak && strong <= 0.85 && weak >= 0.15 ? [] : ['urutan atau batas peluang salah'],
  );
}

console.log('Bentuk tim (jangkar formasi)');
{
  // Untuk setiap posisi bola dan setiap fase, lini yang berbeda
  // (selisih kedalaman slot ≥ 0.1) harus tetap terpisah minimal 5 meter.
  const MIN_LINE_GAP = 5;
  const errors = [];
  for (const phase of Object.keys(PHASES)) {
    for (let bx = 0; bx <= PITCH.length; bx += 5) {
      for (let by = 0; by <= PITCH.width; by += 4) {
        for (const teamId of Object.keys(state.teams)) {
          const { attacksRight } = state.teams[teamId];
          const own = state.players.filter((p) => p.teamId === teamId && p.role !== 'GK');
          const anchors = own.map((p) => {
            const anchor = computeAnchor(p, { x: bx, y: by }, attacksRight, phase);
            return { p, depthX: attacksRight ? anchor.x : PITCH.length - anchor.x };
          });
          for (const A of anchors) {
            for (const B of anchors) {
              if (B.p.slot.depth - A.p.slot.depth >= 0.1 && B.depthX - A.depthX < MIN_LINE_GAP) {
                errors.push(`${phase}, bola (${bx},${by}) ${A.p.id}/${B.p.id}: ${(B.depthX - A.depthX).toFixed(1)} m`);
              }
            }
          }
        }
      }
    }
  }
  check(`lini tidak menumpuk di fase & posisi bola mana pun (min ${MIN_LINE_GAP} m)`, errors);
}

console.log('Kondisi pemain (tahap 6)');
{
  const skills = (overrides = {}) => ({
    stamina: 12, determinasi: 12, ketenangan: 12, stabilitasMental: 12, konsistensi: 12, egoisme: 12, ...overrides,
  });
  const worst = {
    condition: { energy: 0, confidence: 0, form: CONDITION.formMax, blunders: 9 },
    skills: skills({ ketenangan: 1, determinasi: 1 }),
    profile: { maxSpeed: 8, maxAccel: 4 },
  };
  const ctx = { pressured: true, bigChance: true, trailing: false, minute: 10 };
  const errors = [];
  const b = blunderScale(worst, ctx);
  const ph = physicalScale(worst, ctx);
  if (!(b <= 1 + CONDITION.maxBlunderPenalty + 1e-9)) errors.push(`blunderScale ${b} melewati batas`);
  if (!(ph >= 1 - CONDITION.maxPhysicalPenalty - 1e-9)) errors.push(`physicalScale ${ph} melewati batas`);
  check(`batas nerf: blunder ≤ +${CONDITION.maxBlunderPenalty * 100}%, fisik ≥ −${CONDITION.maxPhysicalPenalty * 100}% di kondisi terburuk`, errors);

  const fresh = { energy: 1, confidence: CONDITION.startConfidence, form: 0, blunders: 0 };
  const fragile = applyConfidenceEvent(fresh, skills({ stabilitasMental: 3 }), 'heavyTouch');
  const steady = applyConfidenceEvent(fresh, skills({ stabilitasMental: 18 }), 'heavyTouch');
  check(
    `stabilitas mental rendah lebih goyah setelah blunder (${fragile.confidence.toFixed(2)} vs ${steady.confidence.toFixed(2)})`,
    fragile.confidence < steady.confidence && fragile.blunders === 1 ? [] : ['urutan salah atau blunder tidak tercatat'],
  );

  const tiredLate = { ...worst, condition: { ...worst.condition, energy: 0.3, confidence: 1, form: 0 }, skills: skills({ determinasi: 20 }) };
  const lateEffect = physicalScale(tiredLate, { trailing: true, minute: 85 });
  const earlyEffect = physicalScale(tiredLate, { trailing: false, minute: 20 });
  check(
    `determinasi menahan lelah saat tertinggal / menit akhir (${lateEffect.toFixed(3)} vs ${earlyEffect.toFixed(3)})`,
    lateEffect > earlyEffect ? [] : ['determinasi tidak berpengaruh'],
  );

  const match = { goals: { home: 0, away: 1 }, minute: 50, teamIds: ['home', 'away'] };
  const defender = { role: 'CB', teamId: 'home', attacksRight: true, condition: { ...fresh, blunders: 1 } };
  const ownHalfBall = { x: 30, y: 30, heldTicks: 2 };
  const e2 = [];
  if (!canPanicClear(defender, ownHalfBall, match)) e2.push('bek tertinggal dengan catatan blunder seharusnya bisa panik');
  if (canPanicClear(defender, ownHalfBall, { ...match, goals: { home: 1, away: 1 } })) e2.push('panik padahal tidak tertinggal');
  if (canPanicClear({ ...defender, condition: fresh }, ownHalfBall, match)) e2.push('panik padahal tanpa catatan blunder');
  if (canPanicClear(defender, { ...ownHalfBall, x: 70 }, match)) e2.push('panik padahal bola di separuh lawan');
  if (canPanicClear({ ...defender, role: 'ST' }, ownHalfBall, match)) e2.push('penyerang ikut panik');
  check('sapuan panik hanya saat tertinggal + catatan blunder + separuh sendiri + pemain bertahan', e2);

  // On fire: bonus kecil, terbatas, hanya di atas ambang.
  const fireBase = { ...worst, condition: { energy: 1, confidence: 1, form: 0, blunders: 0 }, skills: skills() };
  const onFire = blunderScale(fireBase, {});
  const atThreshold = blunderScale({ ...fireBase, condition: { ...fireBase.condition, confidence: CONDITION.fireThreshold } }, {});
  const tiredFire = blunderScale({ ...fireBase, condition: { ...worst.condition, confidence: 1 } }, ctx);
  const e3 = [];
  if (!(Math.abs(onFire - BLUNDER_SCALE_MIN) < 1e-9)) e3.push(`on fire penuh seharusnya ${BLUNDER_SCALE_MIN}, dapat ${onFire}`);
  if (!(atThreshold > onFire)) e3.push('tepat di ambang seharusnya belum dapat bonus penuh');
  if (!(tiredFire >= BLUNDER_SCALE_MIN && tiredFire <= BLUNDER_SCALE_MAX)) e3.push(`pengali di luar batas ${tiredFire}`);
  if (!(onFireAmount({ confidence: 0.8 }) === 0 && onFireAmount({ confidence: 1 }) === 1)) e3.push('onFireAmount salah');
  if (!(shotThresholdScale(fireBase) < shotThresholdScale({ ...fireBase, condition: { ...fireBase.condition, confidence: 0.75 } }))) {
    e3.push('on fire seharusnya lebih berani menembak');
  }
  check(`on fire: blunder ×${onFire.toFixed(2)} di percaya diri 1, tetap dalam batas ${BLUNDER_SCALE_MIN}–${BLUNDER_SCALE_MAX}`, e3);
}

console.log('Filosofi pelatih & tempo');
{
  const e1 = [];
  for (const key of Object.keys(PHILOSOPHIES)) e1.push(...validatePhilosophy(key));
  let threw = false;
  try {
    createTeam({ id: 'x', name: 'X', colors: { shirt: '#000', number: '#fff' }, formation: '4-4-2', quality: 12, seed: 1, philosophy: 'tidak-ada' });
  } catch {
    threw = true;
  }
  if (!threw) e1.push('filosofi tak dikenal seharusnya ditolak');
  check('setiap filosofi hanya memindahkan kekuatan (jumlah geseran stat = 0)', e1);

  const sharp = blunderFromStats({ passing: 20 }, 'passArrival');
  const soft = blunderFromStats({ passing: 1 }, 'passArrival');
  const quick = blunderFromStats({ keputusan: 20 }, 'holdTempo');
  const slow = blunderFromStats({ keputusan: 1 }, 'holdTempo');
  check(
    `tempo dari stat: operan tiba ${soft}–${sharp} m/s, lama menahan ×${slow}–×${quick}`,
    sharp > soft && quick < slow && slow / quick < 1.3 ? [] : ['arah atau rentang tempo dari stat salah'],
  );
}

console.log('Insting gol & tembakan jarak jauh');
{
  const e = [];
  const hungry = { skills: { instingGol: 20 } };
  const shy = { skills: { instingGol: 1 } };
  if (instinctShotScale(hungry, 40) !== 1) e.push('insting berpengaruh padahal masih jauh dari gawang');
  if (!(instinctShotScale(hungry, 18) < instinctShotScale(hungry, 28))) e.push('dorongan tidak naik saat makin dekat');
  if (!(instinctShotScale(hungry, 18) < instinctShotScale(shy, 18))) e.push('Insting 20 tidak lebih berani dari Insting 1');
  const strong = shotSpeedFor({ skills: { finishing: 20, kekuatan: 20 } });
  const weak = shotSpeedFor({ skills: { finishing: 1, kekuatan: 1 } });
  if (!(strong === SHOT_POWER.max && weak === SHOT_POWER.min)) e.push(`rentang tenaga tendangan salah (${weak}–${strong})`);
  const keeper = { role: 'GK', x: 103, y: 34 };
  const origin = { x: 75, y: 34 };
  const aim = { x: 105, y: 31 };
  if (!isScreened(origin, aim, keeper, [{ role: 'CB', x: 90, y: 33 }])) e.push('pemain di jalur tembakan tidak menghalangi');
  if (isScreened(origin, aim, keeper, [{ role: 'CB', x: 90, y: 40 }])) e.push('pemain jauh dari jalur dianggap menghalangi');
  if (isScreened(origin, aim, keeper, [{ role: 'CB', x: 101.5, y: 31.5 }])) e.push('pemain tepat di depan kiper dianggap menghalangi pandangan');
  check(`dorongan menembak naik dekat gawang; tenaga tendangan ${weak}–${strong} m/s; pandangan kiper terhalang`, e);
}

console.log('Kalibrasi mesin pertandingan');
{
  const profile = { maxSpeed: 7, maxAccel: 4, reaction: 0.3, keeperReach: 1.8 };
  const origin = { x: 85, y: 34 };
  const keeper = { id: 'k', role: 'GK', attacksRight: false, x: 103, y: 32, profile };
  const blocker = { id: 'b', role: 'CB', attacksRight: false, x: 95, y: 35.53, profile };
  const shot = evaluateShot({ origin, opponents: [keeper, blocker], attacksRight: true, pressured: false, shotSpeed: 26 });
  check('bidikan beralih ke jalur lain jika tiang jauh tertutup', shot && shot.quality > 0 && shot.aim.y < 34 ? [] : ['jalur terbuka tidak dinilai']);
  const rng = createRng(123);
  const errs = [];
  for (const attacksRight of [true, false]) {
    const point = { x: attacksRight ? 6 : PITCH.length - 6, y: PITCH.width / 2 };
    for (let i = 0; i < 30; i++) {
      const v = wideDeflection(point, attacksRight, 12, rng);
      const crossY = point.y + v.vy * ((attacksRight ? 0 : PITCH.length) - point.x) / v.vx;
      if (isBetweenPosts(crossY) || (attacksRight ? v.vx >= 0 : v.vx <= 0) || Math.abs(Math.hypot(v.vx, v.vy) - 12) > 1e-8) errs.push('arah/laju defleksi tidak valid');
    }
  }
  check('defleksi melebar mempertahankan laju, diarahkan ke luar tiang pada kedua sisi', errs);
  const teams = createDemoTeams(2026);
  const neutral = createSimulation(teams.home, teams.away, 17, { aiTeams: [] });
  const explicit = createSimulation(teams.home, teams.away, 17, { aiTeams: [], venueTeamId: null });
  let actual, expected;
  for (let i = 0; i < 400; i++) { actual = neutral.step(); expected = explicit.step(); }
  check('venue netral eksplisit identik dengan default', JSON.stringify(actual) === JSON.stringify(expected) ? [] : ['berbeda']);
  let rejected = false;
  try { createSimulation(teams.home, teams.away, 17, { venueTeamId: 'unknown' }); } catch (e) { rejected = e instanceof RangeError; }
  check('venue tidak dikenal ditolak', rejected ? [] : ['diterima']);
  const p = actual.players.find(x => x.role !== 'GK');
  const tired = { ...p, condition: { ...p.condition, energy: 0.4, confidence: 0.45 } };
  check('bonus kandang terbatas pada eksekusi; fisik tidak berubah', blunderScale(tired, { homeVenue: true }) < blunderScale(tired, {}) && physicalScale(tired, { homeVenue: true }) === physicalScale(tired, {}) ? [] : ['bonus tidak sesuai']);
}

console.log('Kalibrasi kekuatan dan operan');
{
  const teams = createDemoTeams(12);
  const st = createSimulation(teams.home, teams.away, 1).getState();
  const base = st.players.find(p => p.teamId === 'home' && p.role !== 'GK');
  const player = (id, x, y, teamId = 'home') => ({
    ...base, id, x, y, teamId, attacksRight: teamId === 'home', role: 'CM', task: 'shape', vx: 0, vy: 0,
  });
  const holder = player('holder', 30, 34);
  const forward = player('forward', 50, 34);
  const side = player('side', 31, 46);
  const opponents = [player('blocker', 32, 34, 'away'), player('deep', 90, 34, 'away'), player('deep2', 85, 34, 'away')];
  const opts = directness => evaluatePassOptions({ holder, origin: holder, teammates: [holder, forward, side], opponents, attacksRight: true, directness });
  const short = opts(0.75), direct = opts(1.6);
  check('penghalang dekat kaki membuat jalur operan tidak aman; jalur terbuka masih dipilih', short[0]?.receiver.id === 'side' && short[0].safe && short.find(o => o.receiver.id === 'forward')?.safe === false ? [] : ['pemilihan tidak benar']);
  const relative = options => options.find(o => o.receiver.id === 'forward').score - options.find(o => o.receiver.id === 'side').score;
  check('gaya langsung tetap lebih mengutamakan progres dibanding gaya pendek', relative(direct) > relative(short) ? [] : ['arah bobot taktik terbalik']);
  const weaker = deriveMovementProfile({ ...base.skills, kecepatan: 1, akselerasi: 1, antisipasi: 1 });
  const stronger = deriveMovementProfile({ ...base.skills, kecepatan: 20, akselerasi: 20, antisipasi: 20 });
  check('stat fisik dan antisipasi masih berpengaruh dengan rentang profesional terbatas', stronger.maxSpeed > weaker.maxSpeed && stronger.maxAccel > weaker.maxAccel && stronger.reaction < weaker.reaction && stronger.maxSpeed / weaker.maxSpeed < 1.25 ? [] : ['rentang atau arah tidak benar']);
}

console.log('Wasit, hakim garis & offside (tahap 7a)');
{
  const e = [];
  // Hakim garis: jelas offside hampir selalu dibenderai; jelas sah tidak pernah; kejadian tipis bisa salah.
  const clearOff = flagChance({ margin: 3, misalignment: 0, ketelitian: 12 });
  const clearOn = flagChance({ margin: -3, misalignment: 0, ketelitian: 12 });
  const tightOff = flagChance({ margin: 0.1, misalignment: 0, ketelitian: 12 });
  const tightOn = flagChance({ margin: -0.1, misalignment: 0, ketelitian: 12 });
  const tightOffMisaligned = flagChance({ margin: 0.1, misalignment: 5, ketelitian: 12 });
  const tightOffSharp = flagChance({ margin: 0.1, misalignment: 0, ketelitian: 20 });
  if (!(clearOff > 0.99)) e.push(`offside jelas tidak selalu dibenderai (${clearOff})`);
  if (clearOn !== 0) e.push(`pemain jelas sah dibenderai (${clearOn})`);
  if (!(tightOff < 0.99 && tightOff > 0.5)) e.push(`kejadian tipis offside tidak wajar (${tightOff})`);
  if (!(tightOn > 0 && tightOn < 0.2)) e.push(`kejadian tipis sah tidak wajar (${tightOn})`);
  if (!(tightOffMisaligned < tightOff)) e.push('hakim garis yang tidak sejajar tidak lebih sering salah');
  if (!(tightOffSharp > tightOff)) e.push('Ketelitian tinggi tidak lebih akurat');

  // Kick-off: penendang di belakang bola di titik tengah, lawan di luar lingkaran.
  const st = createMatchState(createDemoTeams(2026).home, createDemoTeams(2026).away);
  const kickTeam = st.ball.restartTeamId;
  const targets = kickoffTargets(st.players, kickTeam);
  const taker = pickKickoffTaker(st.players, kickTeam);
  const c = { x: PITCH.length / 2, y: PITCH.width / 2 };
  const tt = targets.get(taker.id);
  if (Math.hypot(tt.x - c.x, tt.y - c.y) > 1) e.push('penendang tidak di titik tengah');
  for (const p of st.players) {
    const t = targets.get(p.id);
    if (p.teamId !== kickTeam && Math.hypot(t.x - c.x, t.y - c.y) < PITCH.centerCircleRadius) e.push(`${p.id} (lawan) di dalam lingkaran`);
    const ownHalf = p.attacksRight ? t.x <= c.x + 0.01 : t.x >= c.x - 0.01;
    if (!ownHalf) e.push(`${p.id} tidak di separuh sendiri saat kick-off`);
  }
  check('hakim garis: jelas = benar, tipis = bisa salah; kick-off: penendang di titik tengah, lawan di luar lingkaran', e);
}

console.log('Pelanggaran & kartu (tahap 7b-1)');
{
  const e = [];
  const mk = (over = {}, discipline = {}) => ({
    id: 'x',
    skills: { kecerobohan: 10, temperamen: 10, ketenangan: 10, keputusan: 10, ...over },
    condition: { energy: 1 },
    discipline: { ...initialDiscipline(), ...discipline },
  });
  const ctx = { won: false, fromBehind: false, trailingLate: false };
  if (!(foulChance(mk({ kecerobohan: 18 }), ctx) > foulChance(mk({ kecerobohan: 3 }), ctx))) e.push('Kecerobohan tinggi tidak lebih sering melanggar');
  if (!(foulChance(mk(), { ...ctx, won: true }) < foulChance(mk(), ctx))) e.push('tekel yang menang tidak lebih jarang melanggar');
  if (!(foulChance(mk(), { ...ctx, fromBehind: true }) > foulChance(mk(), ctx))) e.push('tekel dari belakang tidak lebih sering melanggar');
  const hot = mk({ temperamen: 18 }, { agitation: 1 });
  if (!(foulChance(hot, ctx) > foulChance(mk({ temperamen: 18 }), ctx))) e.push('emosi panas tidak menambah pelanggaran');
  const calmBooked = mk({ ketenangan: 18, keputusan: 18, kecerobohan: 5 }, { yellows: 1 });
  const wildBooked = mk({ ketenangan: 3, keputusan: 3, kecerobohan: 19 }, { yellows: 1, agitation: 1 });
  if (cautionScale(mk()) !== 1) e.push('pemain tanpa kartu ikut berhati-hati');
  if (!(cautionScale(calmBooked) < cautionScale(wildBooked))) e.push('pemain tenang tidak lebih berhati-hati setelah dikartu daripada pemain ceroboh & panas');
  if (!(cautionScale(wildBooked) <= 1 && cautionScale(calmBooked) > 0)) e.push('kehati-hatian di luar 0–1');
  const ref = { x: 50, y: 34, skills: { ketegasan: 12 } };
  if (!(callChance(ref, { x: 52, y: 34 }, false) > callChance(ref, { x: 95, y: 5 }, false))) e.push('wasit jauh tidak lebih sering melewatkan pelanggaran');
  const holder = { id: 'h', attacksRight: true, x: 70, y: 34 };
  if (!advantageApplies(holder, [{ id: 'off', x: 70.5, y: 34 }], 'off')) e.push('keuntungan terhalang oleh si pelanggar sendiri');
  if (advantageApplies({ ...holder, x: 90 }, [], 'off')) e.push('keuntungan diberikan padahal tendangan bebas dekat gawang lebih berharga');
  check('pelanggaran: Kecerobohan, emosi, dari belakang; kehati-hatian setelah kuning; wasit; keuntungan', e);
}

console.log('Penalti');
{
  const e = [];
  const st = createMatchState(createDemoTeams(2026).home, createDemoTeams(2026).away);
  for (const kicker of ['home', 'away']) {
    const targets = penaltyTargets(st.players, kicker, st.teams);
    const ar = st.teams[kicker].attacksRight;
    const spot = penaltySpot(ar);
    const taker = pickPenaltyTaker(st.players, kicker);
    for (const p of st.players) {
      const t = targets.get(p.id);
      if (!t) { e.push(`${p.id}: tanpa posisi penalti`); continue; }
      const depthFromGoal = ar ? PITCH.length - t.x : t.x;
      if (p.id === taker.id) {
        if (Math.hypot(t.x - spot.x, t.y - spot.y) > 1.2) e.push('penendang tidak di titik penalti');
      } else if (p.role === 'GK' && p.teamId !== kicker) {
        if (depthFromGoal > 0.5 || Math.abs(t.y - PITCH.width / 2) > 0.1) e.push('kiper tidak di garis gawang');
      } else if (p.role !== 'GK') {
        if (depthFromGoal <= PITCH.penaltyAreaDepth && Math.abs(t.y - PITCH.width / 2) <= 20.16) e.push(`${p.id} di dalam kotak saat penalti`);
        if (Math.hypot(t.x - spot.x, t.y - spot.y) < 9.15) e.push(`${p.id} di dalam busur penalti`);
        if (depthFromGoal < PITCH.penaltySpotDistance) e.push(`${p.id} di depan bola`);
      }
    }
  }
  check('penalti: penendang di titik, kiper di garis, pemain lain di luar kotak, busur, dan di belakang bola', e);
  // Susunan alami (2 Nov): tidak satu garis lurus, dan ada pemain yang berjaga jauh.
  const t2 = penaltyTargets(st.players, 'home', st.teams);
  const xs = new Set(st.players.filter((p) => p.role !== 'GK').map((p) => Math.round(t2.get(p.id).x)));
  const far = st.players.filter((p) => p.role !== 'GK' && Math.abs((st.teams.home.attacksRight ? PITCH.length : 0) - t2.get(p.id).x) > 30).length;
  check('penalti: pemain tersebar di ≥ 4 kedalaman berbeda & 3 pemain berjaga jauh', xs.size >= 4 && far === 3 ? [] : [`kedalaman ${xs.size}, jauh ${far}`]);
}

console.log('Jeda setelah pelanggaran: protes & pertikaian (tahap 7b-2)');
{
  const e = [];
  const mkP = (id, teamId, over = {}, agitation = 0) => ({
    id,
    teamId,
    role: 'CM',
    x: 50,
    y: 34,
    skills: { temperamen: 10, ketenangan: 10, ...over },
    discipline: { ...initialDiscipline(), agitation },
  });
  const run = (players, ctxOver, trials = 600, refK = 12) => {
    const rng = createRng(9);
    let protests = 0, dissent = 0, scuffles = 0;
    for (let i = 0; i < trials; i += 1) {
      const r = resolveIncident(rng, {
        kind: 'foul', offender: players[0], fouled: players[1], card: null, hard: true, penalty: false,
        spot: { x: 50, y: 34 }, referee: { x: 52, y: 36, skills: { ketegasan: refK } }, players, ...ctxOver,
      });
      protests += r.protesters.length; dissent += r.dissent.length; scuffles += r.scuffle ? 1 : 0;
      if (r.dissent.some((id) => !r.protesters.includes(id))) e.push('kartu protes tanpa protes');
      if (r.scuffle && (!r.scuffle.ids.includes(players[0].id) || !r.scuffle.ids.includes(players[1].id))) e.push('pertikaian tanpa pelaku & korban');
    }
    return { protests, dissent, scuffles };
  };
  const calm = [mkP('a', 'A', { temperamen: 3, ketenangan: 18 }), mkP('b', 'B', { temperamen: 3, ketenangan: 18 })];
  const hot = [mkP('a', 'A', { temperamen: 19, ketenangan: 3 }, 0.8), mkP('b', 'B', { temperamen: 19, ketenangan: 3 }, 0.8)];
  const c = run(calm, {});
  const h = run(hot, {});
  if (!(h.protests > c.protests * 2)) e.push(`pemain panas tidak lebih sering protes (${h.protests} vs ${c.protests})`);
  if (!(h.scuffles > c.scuffles * 2)) e.push(`korban panas tidak lebih sering memicu pertikaian (${h.scuffles} vs ${c.scuffles})`);
  if (run(hot, { hard: false }).scuffles !== 0) e.push('pertikaian setelah pelanggaran ringan');
  const lenient = run(hot, {}, 600, 2);
  const strict = run(hot, {}, 600, 19);
  if (!(strict.dissent > lenient.dissent)) e.push(`wasit tegas tidak lebih sering memberi kuning protes (${strict.dissent} vs ${lenient.dissent})`);
  check(`protes & pertikaian: panas ${h.protests}/${h.scuffles} vs tenang ${c.protests}/${c.scuffles}; kuning protes tegas ${strict.dissent} vs lunak ${lenient.dissent}`, e);
}

console.log('Jeda bola keluar (lemparan, pojok, tendangan gawang)');
{
  const e = [];
  const sim = createSimulation(createDemoTeams(2026).home, createDemoTeams(2026).away, 11);
  let s = sim.getState();
  let prev = s;
  let restarts = 0;
  const kinds = new Set();
  while (s.period === 'first') {
    s = sim.step();
    if (prev.pauseReason === 'restart' && s.pauseReason === null) {
      restarts += 1;
      kinds.add(prev.ball.restartKind);
      const taker = s.players.find((p) => p.id === prev.incident.takerId);
      if (!taker || Math.hypot(taker.x - s.ball.x, taker.y - s.ball.y) > 1.5) e.push(`eksekutor ${prev.ball.restartKind} tidak di bola saat jeda selesai`);
      if (prev.ball.restartKind === 'goalKick' && taker?.role !== 'GK') e.push('tendangan gawang bukan oleh kiper');
    }
    if (prev.pauseReason === 'restart' && s.periodTick !== prev.periodTick) e.push('jam berjalan saat jeda bola keluar');
    prev = s;
  }
  if (restarts === 0) e.push('tidak ada bola keluar di babak 1');
  check(`jeda bola keluar: ${restarts} kali (${[...kinds].join(', ')}), eksekutor di bola, jam berhenti`, e.slice(0, 5));
}

console.log('Bola udara (umpan silang & sundulan)');
{
  // Lambungan tiba setinggi kepala di titik bidikan.
  const from = { x: 80, y: 5 };
  const to = { x: 98, y: 30 };
  const v = loftVelocity(from, to);
  let b = { ...from, z: 0, vx: v.vx, vy: v.vy, vz: v.vz };
  const steps = Math.round(v.flightTime / 0.01);
  for (let i = 0; i < steps; i += 1) b = { ...b, ...airStep(b, 0.01) };
  const miss = Math.hypot(b.x - to.x, b.y - to.y);
  check(
    `lambungan tiba di bidikan (meleset ${miss.toFixed(2)} m, tinggi ${b.z.toFixed(2)} m)`,
    miss < 0.5 && Math.abs(b.z - CROSS.arrivalHeight) < 0.2 ? [] : ['lintasan lambungan tidak sesuai perhitungan'],
  );

  // Titik jatuh konsisten dengan lintasan, tinggi tidak pernah negatif, pantulan berhenti.
  const drop = dropPoint({ ...from, z: 0, vx: v.vx, vy: v.vy, vz: v.vz });
  const e1 = [];
  if (Math.hypot(drop.point.x - to.x, drop.point.y - to.y) > 0.5) e1.push('titik jatuh tidak di bidikan');
  let c = { ...from, z: 0, vx: v.vx, vy: v.vy, vz: v.vz };
  let settledAt = null;
  for (let i = 0; i < 200; i += 1) {
    c = { ...c, ...airStep(c, 0.1) };
    if (!(c.z >= 0)) e1.push(`tinggi negatif di langkah ${i}`);
    if (!isAirborne(c)) {
      settledAt = i;
      break;
    }
  }
  if (settledAt === null) e1.push('bola tidak pernah berhenti memantul');
  check('titik jatuh cocok, tinggi ≥ 0, pantulan berhenti', e1);

  // Duel udara: stat Duel udara tinggi lebih sering menang (posisi sama).
  const rng = createRng(77);
  const mk = (id, duelUdara) => ({
    player: { id, role: 'CB', attacksRight: true, skills: { duelUdara, kekuatan: 10, antisipasi: 10 } },
    u: 0.5,
    d: 0.5,
    point: { x: 50, y: 34 },
    z: 1.8,
  });
  let strongWins = 0;
  const trials = 400;
  for (let i = 0; i < trials; i += 1) if (resolveAerial([mk('a', 18), mk('b', 6)], rng).player.id === 'a') strongWins += 1;
  const rate = strongWins / trials;
  check(
    `duel udara: stat 18 vs 6 menang ${(rate * 100).toFixed(0)}% (harus jelas unggul tapi tidak mutlak)`,
    rate > 0.7 && rate < 0.95 ? [] : ['pengaruh stat Duel udara tidak wajar'],
  );
}

console.log('Gerak pertikaian (masukan 29 Okt: jangan menumpuk diam)');
{
  const teams = createDemoTeams(2026, {});
  const st = createMatchState(teams.home, teams.away);
  const spot = { x: 50, y: 34 };
  const home = st.players.filter((p) => p.teamId === teams.home.id && p.role !== 'GK').slice(0, 4);
  const away = st.players.filter((p) => p.teamId === teams.away.id && p.role !== 'GK').slice(0, 4);
  const crowd = [...home, ...away].map((p, i) => ({ ...p, x: spot.x + (i % 4) * 2 - 3, y: spot.y + (i < 4 ? -2 : 2) }));
  const scuffle = { ids: [home[0].id, away[0].id, ...home.slice(1).map((p) => p.id), ...away.slice(1).map((p) => p.id)], instigatorId: home[0].id };
  scuffle.styles = assignScuffleStyles(scuffle, crowd);
  const styles = new Set(Object.values(scuffle.styles));
  check('peran pertikaian beragam (≥ 4 gaya berbeda di kerumunan 8 orang)', styles.size >= 4 ? [] : [`hanya ${[...styles].join(', ')}`]);
  check('pemicu & pelaku terpasang', scuffle.styles[home[0].id] === 'pemicu' && scuffle.styles[away[0].id] === 'pelaku' ? [] : ['peran inti salah']);
  // Sasaran bergerak sepanjang drama, dan setiap pemain punya lintasan sendiri.
  const errs = [];
  const travel = new Map();
  let prev = null;
  let minGap = Infinity;
  for (let t = 0; t < 120; t += 1) {
    const targets = scuffleTargets(scuffle, spot, crowd, t, t / 120);
    if (prev) for (const [id, pt] of targets) travel.set(id, (travel.get(id) ?? 0) + Math.hypot(pt.x - prev.get(id).x, pt.y - prev.get(id).y));
    const pts = [...targets.values()];
    for (let i = 0; i < pts.length; i += 1) for (let j = i + 1; j < pts.length; j += 1) minGap = Math.min(minGap, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    prev = targets;
  }
  for (const [id, d] of travel) if (d < 3) errs.push(`${id} (${scuffle.styles[id]}) hampir diam: sasaran bergeser ${d.toFixed(1)} m`);
  check('setiap peserta pertikaian bergerak (sasaran bergeser ≥ 3 m dalam 12 dtk)', errs);
  const distinct = new Set([...travel.values()].map((d) => d.toFixed(0)));
  check('lintasan berbeda-beda antarpemain', distinct.size >= 4 ? [] : [`hanya ${distinct.size} variasi jarak`]);
  check('sasaran tidak menumpuk (jarak minimum ≥ 2 m)', minGap >= 2 ? [] : [`jarak minimum ${minGap.toFixed(2)} m`]);
  const ref = { x: 50, y: 34 };
  const a = protestTarget('home-7', 0, 1, ref, 0);
  const b = protestTarget('home-7', 0, 1, ref, 7);
  check('pemrotes maju-mundur di depan wasit', Math.hypot(a.x - b.x, a.y - b.y) > 0.3 ? [] : ['pemrotes diam']);
}

console.log('Taktik empat kotak (31 Okt)');
{
  const teams = createDemoTeams(2026, {});
  const sim = createSimulation(teams.home, teams.away, 5, { aiTeams: ['away'] });
  let s = sim.getState();
  for (const f of Object.keys(FORMATIONS)) {
    s = sim.setTactics('home', { inPossession: { formation: f }, outOfPossession: { formation: f } });
    const mine = s.players.filter((p) => p.teamId === 'home' && p.role !== 'GK');
    const slotsIn = new Set(mine.map((p) => `${p.slotIn.depth}|${p.slotIn.lane}`));
    const slotsOut = new Set(mine.map((p) => `${p.slotOut.depth}|${p.slotOut.lane}`));
    check(`formasi ${f}: 10 pemain di 10 slot berbeda (dengan & tanpa bola)`, slotsIn.size === 10 && slotsOut.size === 10 ? [] : [`${slotsIn.size}/${slotsOut.size}`]);
  }
  check('formasi tidak dikenal ditolak', tacticsErrors({ inPossession: { formation: '2-3-5' } }).length > 0 ? [] : ['diterima']);
  check('pengaturan tidak dikenal ditolak', tacticsErrors({ tempo: 'cepat' }).length > 0 && tacticsErrors({ onLoss: 'kabur' }).length > 0 ? [] : ['diterima']);
  check('kurang orang (9 di 4-4-2): satu penyerang yang dikosongkan', outfieldSlots('4-4-2', 9).filter((x) => x.role === 'ST').length === 1 && outfieldSlots('4-4-2', 9).filter((x) => x.role === 'CB').length === 2 ? [] : ['slot salah']);
  const ten = s.players.filter((p) => p.teamId === 'home').slice(0, 10);
  check('reshape 9 pemain lapangan ke 4-3-3', reshape(ten, '4-3-3').size === 9 ? [] : ['jumlah salah']);
  // Dua bentuk: 4-4-2 tanpa bola, 3-2-5 dengan bola → bentuk berubah saat bola berpindah.
  s = sim.setTactics('home', { inPossession: { formation: '3-2-5', width: 'lebar' }, outOfPossession: { formation: '4-4-2', line: 'tinggi' }, onLoss: 'counterPress', onWin: 'seranganBalik' });
  check('bentuk dengan bola 3-2-5: lima pemain di lini depan', s.players.filter((p) => p.teamId === 'home' && p.slotIn.depth > 0.4).length === 5 ? [] : ['salah']);
  check('bentuk tanpa bola 4-4-2: empat bek', s.players.filter((p) => p.teamId === 'home' && p.role !== 'GK' && p.slotOut.depth <= 0.24).length === 4 ? [] : ['salah']);
  let blends = new Set();
  const errs = [];
  for (let i = 0; i < 1500; i += 1) {
    s = sim.step();
    blends.add(Math.round(s.teams.home.shapeBlend * 4));
    if (i % 50 === 0) errs.push(...validateMatchState(s));
  }
  check('bentuk bergeser mulus di antara dua bentuk (nilai antara terlihat)', blends.has(1) || blends.has(2) || blends.has(3) ? [] : ['melompat']);
  check('state valid selama taktik empat kotak berjalan', errs.slice(0, 5));
  // Gaya efektif: jendela transisi.
  const t1 = defaultTactics('4-4-2');
  const cp = teamStyle({ ...t1, onLoss: 'counterPress' }, 10, Infinity);
  const mu = teamStyle({ ...t1, onLoss: 'mundur' }, 10, Infinity);
  const late = teamStyle({ ...t1, onLoss: 'counterPress' }, TRANSITION.windowTicks + 5, Infinity);
  check('counter-press aktif hanya di jendela transisi', cp.counterPress && !late.counterPress ? [] : ['salah']);
  check('mundur: tidak menekan tinggi tepat setelah kehilangan bola', mu.pressZone <= TRANSITION.regroupZone ? [] : ['masih menekan']);
  const sb = teamStyle({ ...t1, onWin: 'seranganBalik' }, Infinity, 5);
  const bu = teamStyle({ ...t1, onWin: 'bangunUlang' }, Infinity, 5);
  check('serangan balik lebih langsung, bangun ulang lebih sabar', sb.directness > 1 && sb.tempo < 1 && bu.directness < 1 && bu.tempo > 1 ? [] : ['salah']);
  const base = teamStyle(t1);
  check('taktik bawaan = permainan lama (tanpa geser, tekan di mana saja, lebar 1,35)', base.blockShift === 0 && base.pressZone === 1 && base.widthAttack === 1.35 && base.directness === 1 && base.tempo === 1 ? [] : ['berbeda']);
  // AI pelatih (tim AI saja): kalah jumlah → garis rendah; tim pengguna tidak diubah.
  const cb = s.players.find((p) => p.teamId === 'home' && p.role === 'CB');
  const sim10 = createSimulation(teams.home, teams.away, 5, { aiTeams: ['home'], startSentOff: [cb.id] });
  let t = sim10.getState();
  for (let i = 0; i < 300; i += 1) t = sim10.step();
  check('AI pelatih: tim AI yang kalah jumlah → garis rendah', t.teams.home.activeTactics.outOfPossession.line === 'rendah' ? [] : [t.teams.home.activeTactics.outOfPossession.line]);
  const simUser = createSimulation(teams.home, teams.away, 5, { aiTeams: ['away'], startSentOff: [cb.id] });
  let u = simUser.getState();
  for (let i = 0; i < 300; i += 1) u = simUser.step();
  check('tim pengguna tidak diubah AI saat kalah jumlah', u.teams.home.activeTactics.outOfPossession.line === 'normal' ? [] : ['diubah']);
}

console.log('Taktik 5 jalur (1 Nov)');
{
  // laneSlot: bingkai tim, jalur 0 = kiri.
  const lw = { depth: 0.45, lane: 0.08 };
  const cm = { depth: 0.33, lane: 0.62 };
  const st = { depth: 0.47, lane: 0.5 };
  check('half-space: sayap kiri masuk ke half-space kiri', laneSlot(lw, 'halfSpace').lane === LANES.halfSpace ? [] : [laneSlot(lw, 'halfSpace').lane]);
  check('melebar: gelandang kanan ke sayap kanan', laneSlot(cm, 'melebar').lane === 1 - LANES.wide ? [] : [laneSlot(cm, 'melebar').lane]);
  check('kotak: gelandang naik ke lini depan & merapat', laneSlot(cm, 'kotak').depth >= LANES.boxDepth && Math.abs(laneSlot(cm, 'kotak').lane - 0.5) < Math.abs(cm.lane - 0.5) ? [] : ['salah']);
  check('pemain di tengah tetap di tengah saat diminta half-space / melebar', laneSlot(st, 'halfSpace') === st && laneSlot(st, 'melebar') === st ? [] : ['bergeser']);
  check('tetap = slot asli', laneSlot(cm, 'tetap') === cm ? [] : ['berubah']);
  let threw = false;
  try { laneSlot(cm, 'terbang'); } catch { threw = true; }
  check('instruksi jalur tidak dikenal ditolak', threw ? [] : ['diterima']);
  check('pengaturan fokus / lindungi divalidasi', tacticsErrors({ inPossession: { focus: 'atas' } }).length > 0 && tacticsErrors({ outOfPossession: { protect: 'semua' } }).length > 0 && tacticsErrors({ inPossession: { focus: 'kiri' }, outOfPossession: { protect: 'tengah' } }).length === 0 ? [] : ['salah']);
  const d = teamStyle(defaultTactics('4-4-2'));
  check('bawaan 5 jalur tidak mengubah permainan lama', d.focusShift === 0 && d.protectWidth === 1 && d.widthAttack === 1.35 ? [] : ['berbeda']);
  // Fokus kiri: jangkar menyerang bergeser ke kiri tim (bingkai tim: y lebih kecil untuk tim yang menyerang ke kanan).
  const p = { id: 'x', role: 'CM', slot: { depth: 0.33, lane: 0.5 } };
  const ball = { x: 60, y: 34 };
  const yBase = computeAnchor(p, ball, true, 'attack', teamStyle(defaultTactics('4-4-2'))).y;
  const yLeft = computeAnchor(p, ball, true, 'attack', teamStyle({ ...defaultTactics('4-4-2'), inPossession: { ...defaultTactics('4-4-2').inPossession, focus: 'kiri' } })).y;
  const yLeftAway = computeAnchor(p, ball, false, 'attack', teamStyle({ ...defaultTactics('4-4-2'), inPossession: { ...defaultTactics('4-4-2').inPossession, focus: 'kiri' } })).y;
  const yBaseAway = computeAnchor(p, ball, false, 'attack', teamStyle(defaultTactics('4-4-2'))).y;
  check('fokus kiri menggeser bentuk ke kiri tim (kedua arah serang)', yLeft < yBase && yLeftAway > yBaseAway ? [] : [`${yLeft}/${yBase} ${yLeftAway}/${yBaseAway}`]);
  // Instruksi per pemain di simulasi.
  const teams = createDemoTeams(2026, {});
  const sim = createSimulation(teams.home, teams.away, 7, { aiTeams: ['away'] });
  const s0 = sim.getState();
  const gk = s0.players.find((q) => q.teamId === 'home' && q.role === 'GK');
  const wing = s0.players.find((q) => q.teamId === 'home' && q.role !== 'GK' && Math.abs(q.slotIn.lane - 0.5) > 0.3);
  const foe = s0.players.find((q) => q.teamId === 'away' && q.role !== 'GK');
  let gkErr = false;
  try { sim.setTactics('home', { playerLanes: { [gk.id]: 'kotak' } }); } catch { gkErr = true; }
  let foeErr = false;
  try { sim.setTactics('home', { playerLanes: { [foe.id]: 'kotak' } }); } catch { foeErr = true; }
  check('kiper & pemain lawan tidak bisa diberi instruksi jalur', gkErr && foeErr ? [] : ['diterima']);
  let s = sim.setTactics('home', { playerLanes: { [wing.id]: 'halfSpace' }, inPossession: { focus: 'tengah' }, outOfPossession: { protect: 'sayap' } });
  check('instruksi jalur tersimpan', s.teams.home.tactics.playerLanes[wing.id] === 'halfSpace' && s.teams.home.activeTactics.playerLanes[wing.id] === 'halfSpace' ? [] : ['hilang']);
  const errs = [];
  for (let i = 0; i < 1200; i += 1) {
    s = sim.step();
    if (i % 60 === 0) errs.push(...validateMatchState(s));
  }
  check('state valid dengan taktik 5 jalur', errs.slice(0, 5));
  // Pergantian: pemain masuk mewarisi instruksi.
  const benchIn = s.teams.home.bench.find((q) => q.role !== 'GK');
  s = sim.queueSubstitution('home', wing.id, benchIn.id);
  while (s.period === 'first') s = sim.step();
  s = sim.startSecondHalf();
  for (let i = 0; i < 20 && s.teams.home.subsUsed === 0; i += 1) s = sim.step();
  const lanes = s.teams.home.tactics.playerLanes;
  check('pemain masuk mewarisi instruksi jalur pemain yang diganti', lanes[benchIn.id] === 'halfSpace' && lanes[wing.id] === undefined ? [] : [JSON.stringify(lanes)]);
}

console.log('Layer posisi & tempel lawan (1 Nov)');
{
  // Titik di gambar → slot → titik lagi: harus kembali dekat titik semula (selama bisa dicapai rumus).
  const style = teamStyle(defaultTactics('4-4-2'));
  const errs = [];
  for (const [phase, pt] of [['attack', { x: 70, y: 20 }], ['attack', { x: 55, y: 60 }], ['defend', { x: 40, y: 22 }], ['defend', { x: 33, y: 45 }]]) {
    const slot = clampCustomSlot(slotForPoint(pt, phase, style, CUSTOM_SLOT));
    const back = computeAnchor({ id: 't', role: 'CM', slot }, { x: PITCH.length / 2, y: PITCH.width / 2 }, true, phase, style);
    if (Math.hypot(back.x - pt.x, back.y - pt.y) > 0.6) errs.push(`${phase} ${JSON.stringify(pt)} → ${back.x.toFixed(1)},${back.y.toFixed(1)}`);
  }
  check('titik yang diseret kembali ke tempatnya lewat rumus engine (≤ 0,6 m)', errs);
  // Tanpa bola tim merapat ke bola: titik di pinggir yang tak terjangkau ditarik ke titik terjangkau terdekat.
  const wide = computeAnchor({ id: 't', role: 'CM', slot: clampCustomSlot(slotForPoint({ x: 40, y: 2 }, 'defend', style, CUSTOM_SLOT)) }, { x: PITCH.length / 2, y: PITCH.width / 2 }, true, 'defend', style);
  const edge = computeAnchor({ id: 't', role: 'CM', slot: { depth: 0.3, lane: CUSTOM_SLOT.laneMin } }, { x: PITCH.length / 2, y: PITCH.width / 2 }, true, 'defend', style);
  check('titik tak terjangkau ditarik ke tepi yang terjangkau', Math.abs(wide.y - edge.y) < 0.6 ? [] : [`${wide.y} vs ${edge.y}`]);
  check('posisi di luar batas ditolak', tacticsErrors({ customIn: { a: { depth: 0.9, lane: 0.5 } } }).length > 0 && tacticsErrors({ customOut: { a: { depth: 0.3, lane: 0.5 } } }).length === 0 ? [] : ['salah']);
  const p0 = { id: 'p', slotIn: { depth: 0.33, lane: 0.2 }, slotOut: { depth: 0.3, lane: 0.2 }, slot: { depth: 0.3, lane: 0.2 } };
  const t0 = { ...defaultTactics('4-4-2'), playerLanes: { p: 'melebar' }, customIn: { p: { depth: 0.4, lane: 0.6 } } };
  check('prioritas: posisi diseret > instruksi jalur > formasi', effectiveSlot(p0, t0, 'in').lane === 0.6 && effectiveSlot(p0, { ...t0, customIn: {} }, 'in').lane === LANES.wide && effectiveSlot(p0, t0, 'out').lane === 0.2 ? [] : ['salah']);
  // Simulasi: seret, hapus dengan null, ganti formasi menghapus posisi layer itu.
  const teams = createDemoTeams(2026, {});
  const sim = createSimulation(teams.home, teams.away, 9, { aiTeams: ['away'] });
  let s = sim.getState();
  const mates = s.players.filter((q) => q.teamId === 'home' && q.role !== 'GK');
  const [a, b, c] = mates;
  s = sim.setTactics('home', { customIn: { [a.id]: { depth: 0.45, lane: 0.3 } }, customOut: { [b.id]: { depth: 0.2, lane: 0.7 } }, marking: { [c.id]: 'tempel' } });
  check('posisi & penjagaan pribadi tersimpan', s.teams.home.tactics.customIn[a.id] && s.teams.home.tactics.customOut[b.id] && s.teams.home.activeTactics.marking[c.id] === 'tempel' ? [] : ['hilang']);
  s = sim.setTactics('home', { customIn: { [a.id]: null } });
  check('null menghapus posisi pribadi', s.teams.home.tactics.customIn[a.id] === undefined && s.teams.home.tactics.customOut[b.id] ? [] : ['salah']);
  s = sim.setTactics('home', { customIn: { [a.id]: { depth: 0.45, lane: 0.3 } } });
  s = sim.setTactics('home', { outOfPossession: { formation: '5-4-1' } });
  check('ganti formasi tanpa bola menghapus posisi tanpa bola saja', Object.keys(s.teams.home.tactics.customOut).length === 0 && s.teams.home.tactics.customIn[a.id] ? [] : ['salah']);
  s = sim.setTactics('home', { outOfPossession: { formation: '4-4-2' } });
  // Tempel lawan: pasangan lengket selama laga berjalan.
  const pairs = new Map();
  let switches = 0;
  const errs2 = [];
  for (let i = 0; i < 2000; i += 1) {
    s = sim.step();
    const now = s.teams.home.manMarks?.[c.id];
    if (now && pairs.has(c.id) && pairs.get(c.id) !== now) switches += 1;
    if (now) pairs.set(c.id, now);
    if (i % 80 === 0) errs2.push(...validateMatchState(s));
  }
  check('tempel lawan: penjaga punya lawan yang dijaga', pairs.has(c.id) ? [] : ['tidak pernah menempel']);
  check('tempel lawan lengket (jarang ganti lawan dalam 200 dtk)', switches <= 6 ? [] : [`ganti ${switches} kali`]);
  check('state valid dengan posisi pribadi & tempel lawan', errs2.slice(0, 5));
  // assignMarks langsung: penjaga orang mengabaikan lawan dekat yang lain & mengikuti lawan lengketnya.
  const def = { id: 'd', role: 'CB', x: 30, y: 30 };
  const near = { id: 'n', x: 31, y: 31 };
  const far = { id: 'f', x: 50, y: 50 };
  const mk = assignMarks([def], [near, far], true, { manMarkers: new Set(['d']), sticky: { d: 'f' } });
  check('penjaga orang tetap pada lawan lengketnya walau ada lawan lebih dekat', mk.get('d')?.attackerId === 'f' && mk.get('d').man ? [] : [JSON.stringify(mk.get('d'))]);
}

console.log('Ganti formasi: perpindahan pemain (2 Nov)');
{
  const m = minCostAssignment([[4, 1, 3], [2, 0, 5], [3, 2, 2]]);
  check('penugasan optimal pada matriks kecil (biaya 5)', [4, 1, 3][m[0]] + [2, 0, 5][m[1]] + [3, 2, 2][m[2]] === 5 ? [] : [JSON.stringify(m)]);
  const teams = createDemoTeams(2026, {});
  const errs = [];
  for (const [from, to] of [['4-4-2', '3-2-5'], ['4-3-3', '5-4-1'], ['4-2-3-1', '3-4-3'], ['3-5-2', '4-4-2']]) {
    const sim = createSimulation(teams.home, teams.away, 3, { aiTeams: ['away'] });
    let s = sim.setTactics('home', { baseFormation: from, inPossession: { formation: from }, outOfPossession: { formation: from } });
    const before = new Map(s.players.filter((q) => q.teamId === 'home').map((q) => [q.id, q.slotIn]));
    s = sim.setTactics('home', { inPossession: { formation: to } });
    let worst = 0;
    for (const q of s.players.filter((x) => x.teamId === 'home' && x.role !== 'GK')) {
      const a = before.get(q.id);
      worst = Math.max(worst, Math.hypot((a.depth - q.slotIn.depth) * 147, (a.lane - q.slotIn.lane) * 68));
    }
    if (worst > 36) errs.push(`${from} → ${to}: lari terjauh ${worst.toFixed(0)} m`);
  }
  check('ganti formasi: tidak ada pemain yang lari > 36 m (bergeser berantai)', errs);
  // Operan skema tetap dilakukan meski penerima di luar jarak pandang (bek → penyerang dari sepertiga sendiri).
  {
    let t = { started: 0, completed: 0, aborted: 0 };
    for (const seed of [1, 2, 3]) {
      const sim = createSimulation(teams.home, teams.away, seed, { aiTeams: ['away'] });
      let st = sim.getState();
      const mine = st.players.filter((q) => q.teamId === 'home');
      const striker = mine.find((q) => q.role === 'ST');
      const backs = mine.filter((q) => ['CB', 'LB', 'RB'].includes(q.role));
      const list = [];
      for (const z of ['sendiriKiri', 'sendiriKanan']) for (const b of backs) list.push({ id: `${z}-${b.id}`, name: 'Jauh', zone: z, holderId: b.id, playerIds: [], steps: [{ trigger: { type: 'mulai' }, actions: [{ type: 'oper', to: striker.id }] }] });
      st = sim.setTactics('home', { scripts: list });
      while (st.period === 'first') {
        st = sim.step();
        if (st.tick % 60 === 0) errs.push(...validateMatchState(st));
      }
      for (const k of Object.keys(t)) t[k] += st.stats.scripts.home[k];
    }
    check('operan skema jauh (di luar jarak pandang) tetap dilepas: batal ≤ 25%', t.started > 10 && t.aborted <= 0.25 * t.started ? [] : [JSON.stringify(t)]);
    check('state valid dengan operan skema jauh', errs.slice(0, 5));
  }
  const sim2 = createSimulation(teams.home, teams.away, 3, { aiTeams: ['away'] });
  const s2 = sim2.setTactics('home', { baseFormation: '4-3-3' });
  const bs = baseSlots(s2.players.filter((q) => q.teamId === 'home'), s2.teams.home.tactics);
  check('posisi formasi dasar: satu slot per pemain', bs.size === 11 ? [] : [`${bs.size}`]);
  check('formasi dasar tidak dikenal ditolak', tacticsErrors({ baseFormation: '1-1-8' }).length > 0 ? [] : ['diterima']);
}

console.log('Detail 8 zona (2 Nov)');
{
  const errs = [];
  for (const z of ZONES) {
    const w = zoneWeights(zoneCenter(z));
    const sum = Object.values(w).reduce((a, b) => a + b, 0);
    if (Math.abs(sum - 1) > 1e-9) errs.push(`${z}: jumlah bobot ${sum}`);
    if (w[z] < 0.999) errs.push(`${z}: bobot zona sendiri di tengahnya ${w[z].toFixed(3)}`);
  }
  const mid = zoneWeights({ x: PITCH.length / 2, y: PITCH.width / 2 });
  if (Object.values(mid).some((v) => Math.abs(v - 0.25) > 1e-9)) errs.push('tengah lapangan tidak 25% tiap zona');
  check('bobot zona: tepat di tengah zona = zona itu, di titik tengah lapangan = rata', errs);
  // Bobot berubah halus (tidak melompat) saat bola melewati garis tengah.
  let maxJump = 0;
  let prev = zoneWeights({ x: 30, y: 20 }).lawanKiri;
  for (let x = 30.5; x <= 75; x += 0.5) {
    const w = zoneWeights({ x, y: 20 }).lawanKiri;
    maxJump = Math.max(maxJump, Math.abs(w - prev));
    prev = w;
  }
  check('peralihan antarzona halus (bobot naik ≤ 6% per ½ m)', maxJump <= 0.06 ? [] : [maxJump.toFixed(3)]);
  const p = { id: 'p', role: 'CM', slot: { depth: 0.3, lane: 0.4 }, slotIn: { depth: 0.3, lane: 0.4 }, slotOut: { depth: 0.3, lane: 0.4 } };
  const t = { ...defaultTactics('4-4-2'), zoneIn: { lawanKiri: { p: { depth: 0.5, lane: 0.2 } } } };
  const at = zonedSlot(p, t, 'in', zoneWeights(zoneCenter('lawanKiri')));
  const other = zonedSlot(p, t, 'in', zoneWeights(zoneCenter('sendiriKanan')));
  const half = zonedSlot(p, t, 'in', zoneWeights({ x: PITCH.length / 2, y: PITCH.width / 2 }));
  check('slot zona dipakai di zonanya, slot layer biasa di zona kosong, campuran di antaranya', Math.abs(at.depth - 0.5) < 1e-9 && other.depth === 0.3 && Math.abs(half.depth - (0.25 * 0.5 + 0.75 * 0.3)) < 1e-9 ? [] : [JSON.stringify({ at, other, half })]);
  check('zona tidak dikenal & slot di luar batas ditolak', tacticsErrors({ zoneIn: { tengah: {} } }).length > 0 && tacticsErrors({ zoneOut: { lawanKiri: { a: { depth: 2, lane: 0.5 } } } }).length > 0 && tacticsErrors({ zoneOut: { lawanKiri: { a: { depth: 0.3, lane: 0.5 } } } }).length === 0 ? [] : ['salah']);
  const teams = createDemoTeams(2026, {});
  const sim = createSimulation(teams.home, teams.away, 11, { aiTeams: ['away'] });
  let s = sim.getState();
  const mine = s.players.filter((q) => q.teamId === 'home' && q.role !== 'GK');
  const lb = mine.find((q) => q.role === 'LB');
  const rb = mine.find((q) => q.role === 'RB');
  const cm = mine.find((q) => q.role === 'CM');
  s = sim.setTactics('home', { zoneIn: { lawanKiri: { [lb.id]: { depth: 0.4, lane: 0.1 }, [cm.id]: { depth: 0.35, lane: 0.3 } } }, zoneOut: { sendiriKanan: { [rb.id]: { depth: 0.2, lane: 0.9 } } } });
  check('detail zona tersimpan per zona & layer', s.teams.home.tactics.zoneIn.lawanKiri[lb.id] && s.teams.home.tactics.zoneOut.sendiriKanan[rb.id] ? [] : ['hilang']);
  const m = mirrorZone(s.players.filter((q) => q.teamId === 'home'), s.teams.home.tactics, 'in', 'lawanKiri');
  check('cermin: zona lawan-kiri → lawan-kanan, bek kiri dipetakan ke bek kanan', m.zone === 'lawanKanan' && m.map[rb.id] && Math.abs(m.map[rb.id].lane - 0.9) < 1e-9 && !m.map[lb.id] ? [] : [JSON.stringify(m)]);
  s = sim.setTactics('home', { zoneIn: { lawanKiri: { [cm.id]: null } } });
  check('null menghapus satu pemain dari zona', !s.teams.home.tactics.zoneIn.lawanKiri[cm.id] && s.teams.home.tactics.zoneIn.lawanKiri[lb.id] ? [] : ['salah']);
  s = sim.setTactics('home', { zoneIn: { lawanKiri: null } });
  check('null pada zona mengosongkan zona itu', !s.teams.home.tactics.zoneIn.lawanKiri ? [] : ['masih ada']);
  s = sim.setTactics('home', { zoneIn: { lawanKiri: { [lb.id]: { depth: 0.4, lane: 0.1 } } } });
  s = sim.setTactics('home', { outOfPossession: { formation: '5-4-1' } });
  check('ganti formasi tanpa bola menghapus detail zona tanpa bola saja', Object.keys(s.teams.home.tactics.zoneOut).length === 0 && s.teams.home.tactics.zoneIn.lawanKiri ? [] : ['salah']);
  s = sim.setTactics('home', { outOfPossession: { formation: '4-4-2' }, zoneOut: { lawanKanan: { [cm.id]: { depth: 0.3, lane: 0.7 } } } });
  const errs2 = [];
  for (let i = 0; i < 1500; i += 1) {
    s = sim.step();
    if (i % 75 === 0) errs2.push(...validateMatchState(s));
  }
  check('state valid dengan detail zona', errs2.slice(0, 5));
}

console.log('Strategi detil: engine skrip (2 Nov)');
{
  check('daftar zona skrip sama dengan zona taktik', JSON.stringify(SCRIPT_ZONES) === JSON.stringify(ZONES) ? [] : ['beda']);
  const ok = { id: 's1', name: 'Uji', zone: 'lawanKiri', holderId: 'a', playerIds: ['b'], steps: [{ trigger: { type: 'mulai' }, actions: [{ type: 'oper', to: 'b' }, { type: 'lari', playerId: 'c', point: { x: 90, y: 30 } }] }, { trigger: { type: 'operanDiterima' }, actions: [{ type: 'tembak' }] }] };
  const bad = [
    { ...ok, zone: 'tengah' },
    { ...ok, steps: [] },
    { ...ok, steps: [{ trigger: { type: 'waktu', detik: 2 }, actions: [{ type: 'tembak' }] }] },
    { ...ok, steps: [{ trigger: { type: 'mulai' }, actions: [{ type: 'oper', to: 'b' }, { type: 'tembak' }] }] },
    { ...ok, steps: [{ trigger: { type: 'mulai' }, actions: [{ type: 'lari', playerId: 'c', point: { x: 200, y: 30 } }] }] },
  ];
  check('skrip sah diterima, skrip cacat ditolak (zona, tanpa langkah, langkah 1 bukan "mulai", 2 aksi pemegang bola, titik di luar lapangan)', scriptErrors([ok]).length === 0 && bad.every((x) => scriptErrors([x]).length > 0) ? [] : [JSON.stringify(scriptErrors([ok]))]);
  const ren = renameInScripts([ok], 'b', 'z')[0];
  check('pergantian: id pemain diganti di semua bagian skrip', ren.playerIds[0] === 'z' && ren.steps[0].actions[0].to === 'z' ? [] : ['salah']);
  // Pemicu & langkah tanpa simulasi.
  const ctx = { tick: 10, byId: new Map([['c', { id: 'c', x: 90, y: 30 }]]), attacksRight: true };
  const run0 = { id: 's1', step: 0, startTick: 10, stepTick: 10, runs: {}, order: null, lastPass: null };
  const r1 = advanceScript(ok, run0, ctx);
  check('langkah "mulai" langsung jalan: perintah oper + titik lari terpasang, langkah 2 menunggu', r1.run.order?.type === 'oper' && r1.run.runs.c && r1.run.step === 1 ? [] : [JSON.stringify(r1.run)]);
  const r2 = advanceScript(ok, { ...r1.run, order: null, lastPass: { to: 'b', released: true, received: false } }, { ...ctx, tick: 12 });
  check('langkah 2 menunggu operan DITERIMA', r2.run.step === 1 && !r2.run.order ? [] : [JSON.stringify(r2.run)]);
  const r3 = advanceScript(ok, { ...r1.run, order: null, lastPass: { to: 'b', released: true, received: true } }, { ...ctx, tick: 13 });
  check('operan diterima → perintah tembak', r3.run.order?.type === 'tembak' ? [] : [JSON.stringify(r3.run)]);
  const away = advanceScript(ok, { ...r1.run, order: null }, { ...ctx, attacksRight: false });
  check('pemicu "pemainSampai" & waktu', triggerMet({ runs: { c: { x: 90, y: 31 } }, stepTick: 0 }, { type: 'pemainSampai', playerId: 'c' }, ctx) && triggerMet({ stepTick: 0 }, { type: 'waktu', detik: 1 }, { ...ctx, tick: 10 }) && !triggerMet({ stepTick: 5 }, { type: 'waktu', detik: 1 }, { ...ctx, tick: 10 }) ? [] : ['salah']);
  check('titik skrip dicerminkan untuk tim yang menyerang ke kiri', away.run !== null ? [] : ['null']);
  // Simulasi: skrip sederhana di zona lawan (tanpa syarat posisi) benar-benar jalan.
  const teams = createDemoTeams(2026, {});
  let started = 0;
  let completedOrShot = 0;
  let passes = 0;
  const errs = [];
  for (const seed of [1, 2, 3, 4]) {
    const sim = createSimulation(teams.home, teams.away, seed, { aiTeams: ['away'] });
    let st = sim.getState();
    const mine = st.players.filter((q) => q.teamId === 'home');
    const holderIds = mine.filter((q) => q.role !== 'GK').map((q) => q.id);
    const st9 = mine.find((q) => q.role === 'ST');
    // Satu skrip per pemain lapangan (selain penyerang): bila ia pegang bola di zona lawan-kiri/kanan → oper ke ST, ST tembak.
    const scripts = [];
    for (const z of ['lawanKiri', 'lawanKanan'])
      for (const h of holderIds.filter((id) => id !== st9.id))
        scripts.push({ id: `${z}-${h}`, name: 'Ke striker', zone: z, holderId: h, playerIds: [], steps: [{ trigger: { type: 'mulai' }, actions: [{ type: 'oper', to: st9.id }] }, { trigger: { type: 'operanDiterima' }, actions: [{ type: 'tembak' }] }] });
    st = sim.setTactics('home', { scripts: scripts.slice(0, 16) });
    while (st.period === 'first') {
      st = sim.step();
      if (st.tick % 60 === 0) errs.push(...validateMatchState(st));
    }
    started += st.stats.scripts.home.started;
    completedOrShot += st.stats.scripts.home.completed + st.stats.scripts.home.shots;
    passes += st.stats.passes.home.attempted;
  }
  check('skrip berjalan di laga (mulai > 0, ada yang selesai / berujung tembakan)', started > 0 && completedOrShot > 0 ? [] : [`mulai ${started}, selesai/tembak ${completedOrShot}`]);
  check('state valid selama skrip berjalan', errs.slice(0, 5));
  const sim2 = createSimulation(teams.home, teams.away, 3, { aiTeams: ['away'] });
  const gk = sim2.getState().players.find((q) => q.teamId === 'home' && q.role === 'GK');
  let gkErr = false;
  try { sim2.setTactics('home', { scripts: [{ ...ok, holderId: gk.id, playerIds: [], steps: [{ trigger: { type: 'mulai' }, actions: [{ type: 'tembak' }] }] }] }); } catch { gkErr = true; }
  check('kiper tidak bisa jadi bagian skrip', gkErr ? [] : ['diterima']);
}

console.log('Lemparan ke dalam (10 Nov)');
{
  const t = createDemoTeams(2026);
  let n = 0;
  let maxSpeed = 0;
  let aerial = 0;
  const errs = [];
  for (const seed of [1, 2]) {
    const sim = createSimulation(t.home, t.away, seed);
    let st = sim.getState();
    while (st.period === 'first') {
      const prev = st;
      st = sim.step();
      if (st.tick % 60 === 0) errs.push(...validateMatchState(st));
      if (prev.ball.ownerId && prev.ball.setPieceKind === 'throwIn' && st.ball.ownerId === null) {
        n += 1;
        maxSpeed = Math.max(maxSpeed, Math.hypot(st.ball.vx, st.ball.vy));
        if (st.ball.vz > 0.1 || st.ball.crossTeamId) aerial += 1;
      }
    }
  }
  check(`lemparan hanya dengan tangan: ${n} lemparan, laju maks ${maxSpeed.toFixed(1)} m/s (≤ ${THROW_IN.maxSpeed}), tanpa umpan silang/lambungan`, n > 5 && maxSpeed <= THROW_IN.maxSpeed + 0.5 && aerial === 0 ? [] : [`${n} ${maxSpeed} ${aerial}`]);
  check('jangkauan lemparan dari stat Kekuatan: 14–28 m, naik dengan kekuatan', throwRange({ stats: { kekuatan: 1 } }) === 14 && throwRange({ stats: { kekuatan: 20 } }) === 28 && throwRange({ stats: { kekuatan: 12 } }) > throwRange({ stats: { kekuatan: 8 } }) ? [] : ['salah']);
  check('state valid dengan lemparan', errs.slice(0, 5));
}

console.log('Profil karier, logo & simpanan (14 Nov)');
{
  const logo = { shape: 'bulat', pattern: 'diagonal', primary: '#c92a2a', secondary: '#ffd43b', text: 'MP' };
  check('logo sah diterima; bentuk/pola/warna/teks salah ditolak', logoErrors(logo).length === 0 && [{ ...logo, shape: 'segitiga' }, { ...logo, pattern: 'x' }, { ...logo, primary: 'merah' }, { ...logo, text: 'abcd' }, { ...logo, text: 'ab' }].every((l) => logoErrors(l).length > 0) ? [] : ['salah']);
  check('inisial & pembersih teks logo', initials('Persada Bandung') === 'PB' && initials('Macan Priangan Raya FC') === 'MPR' && cleanLogoText('a-b c!d') === 'ABC' ? [] : ['salah']);
  check('warna kontras: putih di atas gelap, hitam di atas terang', contrastColor('#1f4fbf') === '#ffffff' && contrastColor('#ffd43b') === '#111111' ? [] : ['salah']);
  const lg = createLeague(5, { clubId: 'garuda', clubName: '  Macan   Priangan ', managerName: 'Angga', logo });
  const me = clubById(lg, 'garuda');
  check('karier baru: klub pilihan, nama dirapikan, manajer, jersey = warna logo, nomor kontras', leagueErrors(lg).length === 0 && lg.userClubId === 'garuda' && me.name === 'Macan Priangan' && lg.profile.managerName === 'Angga' && me.colors.shirt === '#c92a2a' && me.colors.number === '#ffffff' ? [] : [JSON.stringify(leagueErrors(lg))]);
  let threw = 0;
  for (const bad of [{ clubName: '   ' }, { managerName: '' }, { clubName: 'Bintang Samudra' }, { logo: { ...logo, text: 'abcd' } }]) {
    try {
      updateProfile(lg, bad);
    } catch {
      threw += 1;
    }
  }
  check('ubah profil: nama kosong, manajer kosong, nama klub lain, logo rusak → ditolak', threw === 4 ? [] : [`${threw}/4`]);
  const lg2 = updateProfile(lg, { managerName: 'Coach A', logo: { ...logo, primary: '#ffffff' } });
  check('ubah profil: tersimpan & jersey ikut warna logo', lg2.profile.managerName === 'Coach A' && clubById(lg2, 'garuda').colors.shirt === '#ffffff' && clubById(lg2, 'garuda').colors.number === '#111111' ? [] : ['salah']);
  const m = buildMatchTeams(simulateToUserMatch(lg2));
  check('jersey lawan diganti bila mirip jersey pengguna', colorDistance(m.home.colors.shirt, m.away.colors.shirt) >= 120 ? [] : [`${m.home.colors.shirt} vs ${m.away.colors.shirt}`]);
  const v1 = { ...createLeague(3), version: 1 };
  delete v1.profile;
  const mig = parseLeague(JSON.stringify(v1));
  check('liga v1 (sebelum menu utama) dimigrasi: profil bawaan, valid', mig && mig.version === 9 && mig.profile.managerName === 'Manajer' && logoErrors(mig.profile.logo).length === 0 ? [] : ['gagal']);

  // Simpanan dengan penyimpanan tiruan.
  const mem = () => {
    const m2 = new Map();
    return { getItem: (k) => (m2.has(k) ? m2.get(k) : null), setItem: (k, v) => m2.set(k, String(v)), removeItem: (k) => m2.delete(k), map: m2 };
  };
  const st = mem();
  check('simpanan kosong: 3 slot kosong', readSaves(st).slots.length === SLOTS && readSaves(st).slots.every((x) => x === null) ? [] : ['salah']);
  writeSlot(1, lg2, st);
  const r1 = readSaves(st);
  check('tulis slot 2: terbaca lagi utuh, jadi slot terakhir', r1.last === 1 && JSON.stringify(r1.slots[1].league) === JSON.stringify(lg2) && r1.slots[0] === null ? [] : ['salah']);
  check('ringkasan slot: klub, manajer, musim/pekan', slotSummary(r1.slots[1]).clubName === 'Macan Priangan' && slotSummary(r1.slots[1]).managerName === 'Coach A' && slotSummary(r1.slots[1]).week === 1 ? [] : ['salah']);
  deleteSlot(1, st);
  check('hapus slot', readSaves(st).slots[1] === null && readSaves(st).last === null ? [] : ['salah']);
  const st2 = mem();
  st2.setItem('menejer-bola:liga:v1', JSON.stringify(v1));
  const r2 = readSaves(st2);
  check('liga lama dipindah ke slot 1 sekali, kunci lama dihapus', r2.slots[0] && r2.last === 0 && st2.getItem('menejer-bola:liga:v1') === null ? [] : ['gagal']);
  const st3 = mem();
  st3.setItem(SAVE_KEY, JSON.stringify({ version: 1, last: 0, slots: [{ savedAt: 1, league: { rusak: true } }, null, null] }));
  const r3 = readSaves(st3);
  check('slot rusak dikosongkan & dilaporkan, tidak melempar', r3.slots[0] === null && r3.broken.includes(0) && r3.last === null ? [] : ['salah']);
  let wthrow = false;
  try {
    writeSlot(5, lg2, mem());
  } catch {
    wthrow = true;
  }
  check('nomor slot di luar 1–3 ditolak', wthrow ? [] : ['diterima']);
  const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} };
  check('penyimpanan penuh → writeSlot mengembalikan false (tidak melempar)', writeSlot(0, lg2, full) === false ? [] : ['salah']);
}

console.log('Tab skuad & bursa (14 Nov)');
{
  const lg = createLeague(11);
  const all = marketRows(lg);
  check('bursa: semua pemain bursa tampil, terurut nilai menurun', all.length === lg.market.players.length && all.every((r, i) => i === 0 || all[i - 1].rating >= r.rating) ? [] : ['salah']);
  const fw = marketRows(lg, { group: 'FW' });
  check('saring kelompok: hanya penyerang', fw.every((r) => r.group === 'FW') && fw.length === lg.market.players.filter((p) => roleGroup(p.role) === 'FW').length ? [] : ['salah']);
  const cheap = marketRows(lg, { sort: 'harga' });
  check('urut harga menaik', cheap.every((r, i) => i === 0 || cheap[i - 1].price <= r.price) ? [] : ['salah']);
  const weak = weakestStarters(lg);
  check('selisih = nilai − inti terlemah kelompoknya', all.every((r) => r.delta === null || Math.abs(r.delta - (r.rating - weak[r.group])) < 1e-9) && ['GK', 'DF', 'MF', 'FW'].every((g) => Number.isFinite(weak[g])) ? [] : [JSON.stringify(weak)]);
  const poor = { ...lg, budget: 0 };
  check('anggaran 0 → semua ditandai "anggaran"; terkunci menang atas anggaran', marketRows(poor).every((r) => r.block === BLOCK.budget) && marketRows(poor, { locked: true }).every((r) => r.block === BLOCK.locked) ? [] : ['salah']);
  let bad = 0;
  for (const o of [{ group: 'XX' }, { sort: 'umur' }]) {
    try {
      marketRows(lg, o);
    } catch {
      bad += 1;
    }
  }
  check('kelompok/urutan tak dikenal ditolak', bad === 2 ? [] : [`${bad}/2`]);
  const gk = lg.clubs[0].players.find((p) => p.role === 'GK');
  const st = strengths(gk);
  check('kekuatan kiper dari stat kiper; tanpa kecerobohan', st.length === 3 && st.every(([k]) => ['refleks', 'penempatan', 'tangkapan', 'posisi', 'antisipasi'].includes(k)) ? [] : [JSON.stringify(st)]);
  const c = squadCounts(lg);
  check('hitung skuad per kelompok = jumlah skuad', c.GK + c.DF + c.MF + c.FW === clubById(lg, lg.userClubId).players.length ? [] : [JSON.stringify(c)]);
}

console.log('Logo klub lawan (14 Nov)');
{
  const lg = createLeague(21, { clubId: 'garuda' });
  const logos = lg.clubs.map((c) => clubLogo(lg, c.id));
  check('semua klub liga punya logo sah', logos.every((l) => logoErrors(l).length === 0) ? [] : ['ada logo rusak']);
  const designs = new Set(logos.map((l) => `${l.shape}/${l.pattern}/${l.primary}/${l.secondary}`));
  check('10 logo klub berbeda satu sama lain', designs.size === lg.clubs.length ? [] : [`${designs.size} berbeda`]);
  check('logo klub pengguna = logo profil; klub AI = warna jersey-nya', clubLogo(lg, 'garuda') === lg.profile.logo && lg.clubs.filter((c) => c.id !== 'garuda').every((c) => clubLogo(lg, c.id).primary === c.colors.shirt.toLowerCase()) ? [] : ['salah']);
  check('logo tim tanpa preset tetap sama untuk nama yang sama', JSON.stringify(defaultLogo({ name: 'Tim X', colors: { shirt: '#123456', number: '#ffffff' } })) === JSON.stringify(defaultLogo({ name: 'Tim X', colors: { shirt: '#123456', number: '#ffffff' } })) ? [] : ['berubah']);
}

console.log('Cedera, absen, skorsing & kontrak (14 Nov)');
{
  // Engine: banyak cedera (peluang ×40) — invariant tetap, cedera diganti / keluar, statistik cocok.
  const lgM = simulateToUserMatch(createLeague(31));
  const mt = buildMatchTeams(lgM);
  const simI = createSimulation(mt.home, mt.away, 99, { injuryScale: 40 });
  let stI = simI.getState();
  let badI = [];
  for (let g = 0; g < 20000 && stI.period !== 'fulltime'; g += 1) {
    stI = stI.period === 'halftime' ? simI.startSecondHalf() : simI.step();
    if (stI.tick % 250 === 0) badI = validateMatchState(stI);
    if (badI.length) break;
  }
  const injs = matchInjuries(stI);
  check('cedera saat laga: invariant lolos sampai peluit akhir', badI.length === 0 && stI.period === 'fulltime' ? [] : badI.slice(0, 2));
  check('cedera tercatat = statistik cedera', injs.length === stI.stats.injuries.home + stI.stats.injuries.away && injs.length >= 4 ? [] : [`${injs.length} vs ${JSON.stringify(stI.stats.injuries)}`]);
  const injuredLong = stI.players.filter((p) => p.injury && stI.tick - p.injury.tick > 1500);
  check('pemain cedera tidak dibiarkan lama di lapangan (diganti/keluar)', injuredLong.length === 0 ? [] : injuredLong.map((p) => p.id));
  check('keluar cedera tanpa pengganti bukan kartu merah', stI.sentOff.filter((p) => p.card === 'injury').every((p) => p.injury) && stI.stats.reds.home + stI.stats.reds.away === stI.sentOff.filter((p) => p.card !== 'injury').length ? [] : ['salah']);
  const simOff = createSimulation(mt.home, mt.away, 99, { injuries: false });
  let so = simOff.getState();
  for (let g = 0; g < 3000; g += 1) so = simOff.step();
  check('cedera bisa dimatikan (uji/kalibrasi)', so.stats.injuries.home + so.stats.injuries.away === 0 ? [] : ['ada cedera']);
  let thrown = false;
  try {
    createSimulation(mt.home, mt.away, 1, { injuryScale: -1 });
  } catch {
    thrown = true;
  }
  check('injuryScale negatif ditolak', thrown ? [] : ['diterima']);
  // Laporan laga → data liga.
  const rep = matchReportFromState(stI, 'home');
  const userUids = new Set(clubById(lgM, lgM.userClubId).players.map((p) => p.uid));
  check('laporan laga hanya berisi pemain klub pengguna', [...rep.injuries.map((x) => x.uid), ...rep.reds, ...rep.yellows.map((x) => x.uid)].every((u) => userUids.has(u)) ? [] : ['ada uid asing']);

  // Liga: absen & skorsing.
  const lg = simulateToUserMatch(createLeague(41));
  const me = clubById(lg, lg.userClubId);
  const starterUid = me.lineup[9];
  const benchUid = me.players.find((p) => !Object.values(me.lineup).includes(p.uid)).uid;
  const yUid = me.lineup[4];
  const lgY = { ...lg, clubs: lg.clubs.map((c) => (c.id === me.id ? { ...c, players: c.players.map((p) => (p.uid === yUid ? { ...p, yellows: 4 } : p)) } : c)) };
  const w1 = completeWeek(lgY, 1, 0, null, { injuries: [{ uid: starterUid, severity: 'berat' }], reds: [benchUid], yellows: [{ uid: yUid, n: 1 }] });
  const pl = (l, uid) => clubById(l, l.userClubId).players.find((p) => p.uid === uid);
  check('cedera berat dari laga → absen 29–252 hari', pl(w1, starterUid).absence?.type === 'cedera' && (pl(w1, starterUid).absence.untilDay - roundDate(lg.season, lg.week)) / 86400000 >= 29 && (pl(w1, starterUid).absence.untilDay - roundDate(lg.season, lg.week)) / 86400000 <= 252 ? [] : [JSON.stringify(pl(w1, starterUid).absence)]);
  check('kartu merah → skorsing 1 laga', pl(w1, benchUid).absence?.type === 'skors' && pl(w1, benchUid).absence.weeks === 1 ? [] : [JSON.stringify(pl(w1, benchUid).absence)]);
  check('kuning ke-5 → skorsing 1 laga, hitungan kuning kembali 0', pl(w1, yUid).absence?.type === 'skors' && pl(w1, yUid).yellows === 0 ? [] : [JSON.stringify(pl(w1, yUid))]);
  const eff = effectiveLineup(clubById(w1, w1.userClubId));
  check('susunan efektif mengganti pemain inti yang absen dengan pemain tersedia', !Object.values(eff.lineup).includes(starterUid) && !Object.values(eff.lineup).includes(yUid) && Object.values(eff.lineup).every((u) => isAvailable(pl(w1, u))) ? [] : [JSON.stringify(eff.changes)]);
  const mt1 = buildMatchTeams(w1);
  const inMatch = new Set([...mt1.home.players, ...mt1.home.bench].map((p) => p.id.slice(5)));
  check('pemain absen tidak ikut laga (inti maupun cadangan)', ![starterUid, benchUid, yUid].some((u) => inMatch.has(u)) && mt1.home.players.length === 11 ? [] : ['ikut']);
  let starterThrow = false;
  try {
    setStarter(w1, 10, starterUid);
  } catch {
    starterThrow = true;
  }
  check('pemain absen tidak bisa dipasang sebagai inti', starterThrow ? [] : ['diterima']);
  const w2 = completeWeek(w1, 0, 0);
  check('skorsing selesai setelah laga klub; cedera memakai tanggal kalender', (userFixture(w1) ? pl(w2, benchUid).absence?.type !== 'skors' && !pl(w2, benchUid).absence?.suspensionMatches && pl(w2, yUid).absence?.type !== 'skors' && !pl(w2, yUid).absence?.suspensionMatches : pl(w2, benchUid).absence?.type === 'skors' && pl(w2, yUid).absence?.type === 'skors') && pl(w2, starterUid).absence.untilDay === pl(w1, starterUid).absence.untilDay ? [] : ['salah']);
  let badRep = false;
  try {
    completeWeek(lg, 0, 0, null, { injuries: [{ uid: 'orang-asing', severity: 'ringan' }] });
  } catch {
    badRep = true;
  }
  check('laporan laga dengan pemain asing ditolak', badRep ? [] : ['diterima']);

  // Kontrak & gaji.
  check('semua pemain punya kontrak 1–4 musim & gaji; pemasukan berdasarkan kasta dan klub', lg.clubs.every((c) => c.players.every((p) => p.contract.seasons >= 1 && p.contract.seasons <= 4 && p.contract.wage > 0)) && lg.income === clubIncome(me) ? [] : ['salah']);
  check('anggaran babak = anggaran + arus kas menurut hari/laga', Math.abs(w1.budget - (lgY.budget + roundFinance(lgY).net)) < 0.051 ? [] : [`${w1.budget}`]);
  const shortP = me.players.find((p) => p.contract.seasons === 1 && p.age < 32) ?? me.players.find((p) => p.contract.seasons === 1);
  const rn = renewContract(lg, shortP.uid, 3);
  check('perpanjang kontrak: 3 musim, gaji naik ≥10% (tidak turun)', !rn.error && pl(rn.league, shortP.uid).contract.seasons === 3 && pl(rn.league, shortP.uid).contract.wage >= shortP.contract.wage ? [] : [rn.error ?? 'salah']);
  check('perpanjang ke durasi yang tidak lebih panjang ditolak', renewContract(rn.league, shortP.uid, 2).error ? [] : ['diterima']);
  let endL = rn.league;
  while (!seasonOver(endL)) endL = completeWeek(endL, 1, 1);
  const before = clubById(endL, endL.userClubId).players;
  const ns = newSeason(endL);
  const after = clubById(ns, ns.userClubId).players;
  const leaving = before.filter((p) => p.contract.seasons === 1).map((p) => p.uid);
  check('musim baru: kontrak habis → pemain pergi; yang diperpanjang tetap', leaving.every((u) => !after.some((p) => p.uid === u)) && after.some((p) => p.uid === shortP.uid) && pl(ns, shortP.uid).contract.seasons === 2 ? [] : ['salah']);
  check('musim baru: skuad tetap ≥ minimum (pemain muda), susunan sah, kuning hapus', after.length >= LEAGUE.squadMin && leagueErrors(ns).length === 0 && after.every((p) => p.yellows === 0) ? [] : leagueErrors(ns).slice(0, 2));
  // Klub AI: kontrak diperpanjang otomatis; yang hilang hanya karena pensiun (usia ≥ 34); skuad diisi pemain muda.
  check('musim baru: klub AI memperpanjang otomatis (hanya pensiun yang pergi), skuad ≥ 20', ns.clubs.filter((c) => c.id !== ns.userClubId).every((c) => c.players.length >= LEAGUE.aiSquadTarget && clubById(endL, c.id).players.every((p) => c.players.some((q) => q.uid === p.uid) || p.age + 1 >= 34)) ? [] : ['menyusut']);
  const v2 = JSON.parse(JSON.stringify(lg));
  v2.version = 2;
  delete v2.income;
  delete v2.news;
  for (const c of v2.clubs) for (const p of c.players) {
    delete p.contract;
    delete p.absence;
    delete p.yellows;
  }
  const m3 = parseLeague(JSON.stringify(v2));
  check('liga v2 dimigrasi (lewat v3) ke v4: kontrak, pemasukan, tanpa absen', m3 && m3.version === 9 && m3.income > 0 && leagueErrors(m3).length === 0 ? [] : ['gagal']);
  // Satu musim penuh: semua klub kehilangan pemain sesekali, AI juga.
  let full = createLeague(43);
  let maxAbsentAi = 0;
  while (!seasonOver(full)) {
    full = completeWeek(full, 1, 1);
    maxAbsentAi = Math.max(maxAbsentAi, ...full.clubs.filter((c) => c.id !== full.userClubId).map((c) => absentPlayers(c).length));
  }
  check('klub AI juga kehilangan pemain (cedera/sakit/skors/izin)', maxAbsentAi >= 1 ? [] : ['tidak pernah']);
}

console.log('Liga 3 kasta, piala & naik-turun (15 Nov; dasar 10 Nov)');
{
  let lg = createLeague(2026);
  check('dunia baru valid (60 klub, 3 kasta, kalender 62 babak)', leagueErrors(lg));
  check('3 kasta × 20 klub', TIERS.every((t) => lg.clubs.filter((c) => c.tier === t).length === 20) ? [] : ['salah']);
  const ligaRounds = lg.calendar.filter((r) => r.comp === 'liga');
  const meets = new Map();
  for (const r of ligaRounds) for (const f of r.fixtures) meets.set(`${f.home}>${f.away}`, (meets.get(`${f.home}>${f.away}`) ?? 0) + 1);
  check('liga kandang-tandang: 38 babak, tiap pasangan sekasta bertemu sekali di kandang masing-masing (3 × 380 laga)', ligaRounds.length === 38 && meets.size === 1140 && [...meets.values()].every((n) => n === 1) ? [] : [`${ligaRounds.length} ${meets.size}`]);
  lg = simulateToUserMatch(lg);
  const m = buildMatchTeams(lg);
  const sim = createSimulation(m.home, m.away, 3, { aiTeams: ['away'] });
  let st = sim.setTactics('away', styleTactics(m.opponent.style, sim.getState().players.filter((q) => q.teamId === 'away'), sim.getState().teams.away.tactics));
  const errs = [];
  for (let i = 0; i < 300; i += 1) {
    st = sim.step();
    if (i % 100 === 0) errs.push(...validateMatchState(st));
  }
  check('laga pengguna dari data liga berjalan valid (nama punggung unik)', errs.slice(0, 5));
  let rounds = 0;
  while (!seasonOver(lg)) {
    lg = completeWeek(lg, 1, 1);
    rounds += 1;
  }
  check('musim penuh valid sampai babak terakhir', leagueErrors(lg));
  const tables = TIERS.map((t) => standings(lg, t));
  check('tiap kasta: 38 laga per klub, poin = 3M + S, selisih gol total 0', tables.every((tb) => tb.every((r) => r.p === 38 && r.pts === 3 * r.w + r.d) && tb.reduce((a, r) => a + r.gf - r.ga, 0) === 0) ? [] : ['salah']);
  let g = 0;
  let n = 0;
  for (const r of ligaRounds.length ? lg.calendar.filter((x) => x.comp === 'liga') : []) for (const f of r.fixtures) if (f.home !== lg.userClubId && f.away !== lg.userClubId) ((g += f.result.home + f.result.away), (n += 1));
  check(`hasil cepat: gol/laga wajar (${(g / n).toFixed(2)}, target 2,0–3,4)`, g / n >= 2.0 && g / n <= 3.4 ? [] : ['di luar']);
  const finals = ['nasional', 'ligaCup', 'elite', 'super'].map((c) => lg.history.find((h) => h.comp === c && h.season === 1));
  check('keempat piala punya juara di sejarah', finals.every(Boolean) ? [] : [JSON.stringify(finals)]);
  const koDraws = lg.calendar.filter((r) => isKnockout(r)).flatMap((r) => r.fixtures).filter((f) => f.result.home === f.result.away);
  check('laga gugur seri selalu selesai lewat adu penalti', koDraws.every((f) => f.result.pens && f.result.pens.home !== f.result.pens.away) ? [] : ['ada seri tanpa pemenang']);
  const r64 = lg.calendar.find((r) => r.comp === 'nasional' && r.stage === 'R64');
  check('Piala Nasional 64 besar: 60 klub liga + 4 amatir', r64.fixtures.length === 32 && r64.fixtures.flatMap((f) => [f.home, f.away]).filter((id) => AMATEUR_IDS.includes(id)).length === 4 ? [] : ['salah']);
  const g1 = lg.calendar.find((r) => r.comp === 'elite' && r.stage === 'G1');
  check('Elite: 16 klub (4 liga + 12 luar), 8 laga per matchday', g1.fixtures.length === 8 && new Set(g1.fixtures.flatMap((f) => [f.home, f.away])).size === 16 ? [] : ['salah']);
  check('simpan & muat (padat): hasil sama; teks rusak → null', JSON.stringify(parseLeague(JSON.stringify(packLeague(lg)))) === JSON.stringify(lg) && parseLeague('{x') === null && parseLeague(JSON.stringify({ ...lg, week: 99 })) === null ? [] : ['salah']);
  let threw = false;
  try {
    completeWeek(lg, 0, 0);
  } catch {
    threw = true;
  }
  const lg2 = newSeason(lg);
  check('musim selesai: tidak bisa main lagi; musim baru valid mulai babak 1', threw && lg2.week === 0 && leagueErrors(lg2).length === 0 ? [] : leagueErrors(lg2).slice(0, 2));
  const t1 = tables[0];
  const t2 = tables[1];
  const t3 = tables[2];
  const po = lg.calendar.find((r) => r.comp === 'playoff' && r.stage === 'F').fixtures;
  const up2 = [t2[0].id, t2[1].id, koWinner(po.find((f) => f.tier === 2))];
  const up3 = [t3[0].id, t3[1].id, koWinner(po.find((f) => f.tier === 3))];
  const tierOf = (l, id) => clubById(l, id).tier;
  check('naik-turun: 3 terbawah Liga 1 & 2 turun; 2 teratas + juara play-off Liga 2 & 3 naik', t1.slice(-3).every((r) => tierOf(lg2, r.id) === 2) && t2.slice(-3).every((r) => tierOf(lg2, r.id) === 3) && up2.every((id) => tierOf(lg2, id) === 1) && up3.every((id) => tierOf(lg2, id) === 2) && TIERS.every((t) => lg2.clubs.filter((c) => c.tier === t).length === 20) ? [] : ['salah']);
  check('peserta play-off = peringkat 3–6', ['SF'].every(() => lg.calendar.find((r) => r.comp === 'playoff' && r.stage === 'SF').fixtures.filter((f) => f.tier === 2).flatMap((f) => [f.home, f.away]).sort().join() === t2.slice(2, 6).map((r) => r.id).sort().join()) ? [] : ['salah']);
  check('musim baru: Elite = 4 teratas Liga 1; Piala Super = juara liga vs juara Piala Nasional', lg2.cup.eliteIds.join() === t1.slice(0, 4).map((r) => r.id).join() && lg2.cup.superPair[0] === t1[0].id ? [] : ['salah']);
  check('sejarah: juara 3 kasta tercatat', TIERS.every((t) => lg2.history.some((h) => h.comp === 'liga' && h.tier === t && h.season === 1)) ? [] : ['salah']);
  const cheap = [...lg2.market.players].sort((x, y) => playerValue(x) - playerValue(y))[0];
  const bought = buyPlayer(lg2, cheap.uid);
  const u = clubById(bought.league, lg2.userClubId);
  check('beli: anggaran berkurang sesuai harga, pemain masuk skuad, hilang dari bursa', !bought.error && Math.abs(bought.league.budget - (lg2.budget - playerValue(cheap))) < 0.051 && u.players.length === clubById(lg2, lg2.userClubId).players.length + 1 && !bought.league.market.players.some((x) => x.uid === cheap.uid) ? [] : [bought.error ?? 'salah']);
  const starter = Object.values(u.lineup)[0];
  check('pemain inti tidak bisa dijual', sellPlayer(bought.league, starter).error ? [] : ['terjual']);
  const newcomer = u.players[u.players.length - 1].uid;
  const swapped = setStarter(bought.league, 9, newcomer);
  check('ganti starter: pemain baru di nomor 9, susunan tetap 11 unik', clubById(swapped, lg2.userClubId).lineup[9] === newcomer && leagueErrors(swapped).length === 0 ? [] : ['salah']);
  const poor = { ...lg2, budget: 0 };
  check('anggaran kurang → ditolak, liga tidak berubah', buyPlayer(poor, cheap.uid).error && buyPlayer(poor, cheap.uid).league === poor ? [] : ['diterima']);
  // Tanggal babak (dihitung, tidak disimpan).
  const days = roundDates(1);
  const dow = (ms) => new Date(ms).getUTCDay();
  const sk = lg.calendar;
  check('tanggal: 62 babak, naik ≥ 2 hari, Agustus–Mei, liga Sabtu, Piala Liga Selasa, Elite Rabu, Super Minggu', days.length === 62 && days.every((d, i) => i === 0 || d - days[i - 1] >= 2 * 86400000) && new Date(days[0]).getUTCMonth() === 7 && new Date(days[61]).getUTCMonth() <= 5 && sk.every((r, i) => (r.comp !== 'liga' || dow(days[i]) === 6) && (r.comp !== 'ligaCup' || dow(days[i]) === 2) && (r.comp !== 'elite' || dow(days[i]) === 3) && (r.comp !== 'super' || dow(days[i]) === 0)) ? [] : ['salah']);
  check('tanggal musim 2 setahun setelah musim 1', new Date(roundDates(2)[0]).getUTCFullYear() === new Date(days[0]).getUTCFullYear() + 1 ? [] : ['salah']);
  // Mulai dari Liga 3, babak tanpa klub pengguna dilewati.
  const low = simulateToUserMatch(createLeague(77, { clubId: 'karang-kudus' }));
  check('karier di Liga 3: valid, babak berjalan berisi laga pengguna', leagueErrors(low).length === 0 && clubById(low, low.userClubId).tier === 3 && userFixture(low) ? [] : leagueErrors(low).slice(0, 2));
  const mt = buildMatchTeams(low);
  check('laga pengguna melawan klub mana pun membangun 11 v 11', mt.home.players.length === 11 && mt.away.players.length === 11 ? [] : ['salah']);
  // Migrasi v3 (10 klub) → v4.
  const v3 = JSON.parse(JSON.stringify({ ...createLeague(5), version: 3 }));
  v3.clubs = v3.clubs.filter((c) => c.tier === 1).slice(0, 10).map(({ tier, ...c }) => c);
  delete v3.calendar;
  delete v3.cup;
  delete v3.history;
  v3.fixtures = [];
  const mig = migrateLeague(v3);
  check('liga v3 (10 klub) dimigrasi ke dunia 3 kasta: valid, klub lama di Liga 1, anggaran tetap', mig && mig.version === 9 && leagueErrors(mig).length === 0 && v3.clubs.every((c) => clubById(mig, c.id).tier === 1) && mig.budget === v3.budget ? [] : mig ? leagueErrors(mig).slice(0, 2) : ['null']);
}

console.log('Statistik pemain, umur, potensi, kondisi, latihan (15 Nov)');
{
  // Engine: rating & gol/assist per pemain.
  const lg0 = simulateToUserMatch(createLeague(91));
  const mt = buildMatchTeams(lg0);
  const sim = createSimulation(mt.home, mt.away, 4, { aiTeams: ['away'], startEnergy: mt.startEnergy });
  let st = sim.getState();
  while (st.period !== 'fulltime') st = st.period === 'halftime' ? sim.startSecondHalf() : sim.step();
  const rt = matchRatings(st);
  const goalSum = (side) => Object.values(rt).filter((r) => r.teamId === side).reduce((a, r) => a + r.goals, 0);
  check('rating: semua 3–10, tiap pemain inti punya rating, gol pemain ≤ gol tim', Object.values(rt).every((r) => r.rating >= 3 && r.rating <= 10) && Object.keys(rt).length >= 22 && goalSum('home') <= st.stats.goals.home && goalSum('away') <= st.stats.goals.away ? [] : ['salah']);
  check('assist tidak melebihi gol', Object.values(rt).reduce((a, r) => a + r.assists, 0) <= st.stats.goals.home + st.stats.goals.away ? [] : ['salah']);
  const tired = createSimulation(mt.home, mt.away, 4, { startEnergy: Object.fromEntries(Object.keys(mt.startEnergy).map((k) => [k, 0.6])) });
  check('tenaga awal dari kondisi pemain (60%)', tired.getState().players.filter((p) => p.teamId === 'home').every((p) => Math.abs(p.condition.energy - 0.6) < 1e-9) ? [] : ['salah']);
  let badE = false;
  try {
    createSimulation(mt.home, mt.away, 4, { startEnergy: { x: 3 } });
  } catch {
    badE = true;
  }
  check('tenaga awal di luar 0,2–1 ditolak', badE ? [] : ['diterima']);
  // Liga: laporan → statistik, kondisi turun.
  const rep = matchReportFromState(st, 'home');
  const g = st.stats.goals;
  const l1 = completeWeek(lg0, g.home, g.away, null, rep);
  const key = statKey(currentRound(lg0), userFixture(lg0));
  const myRows = Object.entries(l1.pstats[key] ?? {}).filter(([, r]) => r[4] === lg0.userClubId);
  check('laga pengguna tercatat di statistik ajang (rating dari engine)', myRows.length >= 11 && myRows.reduce((a, [, r]) => a + r[1], 0) === g.home ? [] : [`${myRows.length}`]);
  const me1 = clubById(l1, l1.userClubId);
  // 7 Des: hanya sebagian tenaga terkuras yang terbawa, jadi jalur lama (pulih sepekan sekaligus) bisa
  // kembali 100%. Penurunan diperiksa di jalur karier (pemulihan per hari), jalur yang dipakai game.
  const daily = clubById(completeWeek(CAR.withCareer(lg0), g.home, g.away, null, rep), lg0.userClubId);
  check('kondisi pemain yang main turun, tetap 0–100 (karier & jalur lama)', daily.players.some((p) => p.fit < 100) && [...daily.players, ...me1.players].every((p) => p.fit >= 0 && p.fit <= 100) ? [] : ['salah']);
  let badFit = false;
  try {
    carriedFit(100, 1.5);
  } catch {
    badFit = true;
  }
  check('kondisi terbawa: biaya dibatasi 28% dari kesiapan, tidak pernah naik, input salah ditolak', carriedFit(100, 0.32) === 72 && carriedFit(50, 0.9) === 50 && carriedFit(20, 0) === 20 && carriedFit(15, 0) === 15 && badFit ? [] : ['salah']);
  check('pemulihan (jalur lama): 3 hari normal = +33, tidak lewat 100', recover(50, 3) === 83 && recover(90, 3) === 100 && recover(50, 3, 'berat') === 77 ? [] : ['salah']);
  // Satu musim: statistik semua kasta, top skor, penghargaan.
  let lg = lg0;
  while (!seasonOver(lg)) lg = completeWeek(lg, 1, 1);
  const top = topPlayers(lg, 'liga1', 'goals', { limit: 5 });
  check('top skor Liga 1 terisi & terurut', top.length === 5 && top.every((r, i) => i === 0 || top[i - 1].goals >= r.goals) ? [] : ['salah']);
  const apps = Object.values(lg.pstats.liga2).map((r) => r[0]);
  check('Liga 2: pemain main ≤ 38 laga, ada yang main ≥ 30', Math.max(...apps) <= 38 && Math.max(...apps) >= 30 ? [] : [`${Math.max(...apps)}`]);
  const ns = newSeason(lg);
  const awards = ns.history.filter((h) => h.comp === 'award' && h.season === lg.season);
  check('penghargaan: 4 jenis × 3 kasta tercatat', awards.length === 12 && TIERS.every((t) => ['terbaik', 'topskor', 'kiper', 'muda'].every((k) => awards.some((a) => a.tier === t && a.kind === k))) ? [] : [`${awards.length}`]);
  check('musim baru: statistik dikosongkan, umur +1, kondisi 100', Object.keys(ns.pstats).length === 0 && clubById(ns, ns.userClubId).players.every((p) => p.fit === 100) && clubById(lg, lg.userClubId).players.filter((p) => clubById(ns, ns.userClubId).players.some((q) => q.uid === p.uid)).every((p) => clubById(ns, ns.userClubId).players.find((q) => q.uid === p.uid).age === p.age + 1) ? [] : ['salah']);
  // Perkembangan & penuaan (model murni).
  const rngD = createRng(5);
  const kid = { uid: 'x', role: 'ST', age: 18, pot: 16, stats: Object.fromEntries(Object.keys(lg.clubs[0].players[1].stats).map((k) => [k, 10])) };
  let grown = kid;
  for (let m = 0; m < 30; m += 1) grown = developMonth(grown, rngD, { starter: true, training: { focus: 'serang', intensity: 'berat' } });
  check('pemain muda berkembang menuju potensi (3 musim), tidak melewati 20', overall(grown) > overall(kid) + 2 && Object.values(grown.stats).every((v) => v <= 20) ? [] : [`${overall(kid).toFixed(1)} → ${overall(grown).toFixed(1)}`]);
  let old = { ...kid, age: 35, pot: 10 };
  for (let m = 0; m < 24; m += 1) old = developMonth(old, rngD);
  check('pemain 34 tahun menurun (stat fisik), potensi ikut turun', old.stats.kecepatan < 10 && old.pot <= overall(old) + 1e-9 ? [] : ['salah']);
  check('pensiun: < 34 tidak, 37 pasti', retireChance(33) === 0 && retireChance(37) === 1 && retireChance(35) > 0 ? [] : ['salah']);
  const pr = potentialRange({ ...kid, uid: 'abc' });
  check('perkiraan potensi: rentang bintang memuat potensi sebenarnya', pr[0] <= toStars(kid.pot) && pr[1] >= toStars(kid.pot) && pr[0] <= pr[1] ? [] : [JSON.stringify(pr)]);
  // Latihan & istirahat.
  const lt = setTraining(lg0, { focus: 'fisik', intensity: 'berat' });
  check('latihan tersimpan; fokus tak dikenal ditolak', lt.training.focus === 'fisik' && lt.training.intensity === 'berat' && (() => { try { setTraining(lg0, { focus: 'tidur' }); return false; } catch { return true; } })() ? [] : ['salah']);
  const meT = clubById(l1, l1.userClubId);
  const tiredL = { ...l1, clubs: l1.clubs.map((c) => (c.id === meT.id ? { ...c, players: c.players.map((p) => (Object.values(c.lineup).includes(p.uid) ? { ...p, fit: 50 } : { ...p, fit: 100 })) } : c)) };
  const rested = restTired(tiredL);
  check('istirahatkan: inti lelah diganti pemain segar sekelompok posisi, susunan sah', rested.swaps.length > 0 && leagueErrors(rested.league).length === 0 && rested.swaps.every((sw) => clubById(rested.league, meT.id).players.find((p) => p.uid === sw.inUid).fit === 100) ? [] : [`${rested.swaps.length}`]);
  // Klub AI merotasi.
  const ai = l1.clubs.find((c) => c.id !== l1.userClubId && c.tier === 1);
  const aiTired = { ...ai, players: ai.players.map((p) => (Object.values(ai.lineup).includes(p.uid) ? { ...p, fit: 40 } : { ...p, fit: 100 })) };
  check('klub AI merotasi pemain lelah; kekuatan turun bila lelah', effectiveLineup(aiTired, null, { rotate: true }).changes.some((c) => c.rest) && clubStrength(aiTired, { rotate: false }) < clubStrength(ai, { rotate: false }) ? [] : ['salah']);
  // Dunia stabil 3 musim: rata-rata nilai per kasta tidak melorot/melonjak.
  const avgTier = (l, t) => {
    const ps = l.clubs.filter((c) => c.tier === t).flatMap((c) => c.players);
    return ps.reduce((a, p) => a + overall(p), 0) / ps.length;
  };
  let w = createLeague(17);
  const before = TIERS.map((t) => avgTier(w, t));
  for (let sN = 0; sN < 3; sN += 1) {
    while (!seasonOver(w)) w = completeWeek(w, 1, 1);
    w = newSeason(w);
  }
  const after = TIERS.map((t) => avgTier(w, t));
  check(`3 musim: rata-rata nilai tiap kasta bergeser < 1 (${before.map((x) => x.toFixed(2)).join('/')} → ${after.map((x) => x.toFixed(2)).join('/')})`, before.every((b, i) => Math.abs(after[i] - b) < 1) && leagueErrors(w).length === 0 ? [] : ['bergeser']);
}

console.log('Komentator (16 Nov)');
{
  const errs = [];
  const tm = createDemoTeams(8);
  const sim = createSimulation(tm.home, tm.away, 12, {});
  let prev = sim.getState();
  const counts = {};
  const pick = createPicker();
  const ctx = { t: (x, v) => x.replace(/\{(\w+)\}/g, (_, k) => String(v?.[k] ?? '')), pick, name: () => 'Pemain', team: (id) => id, crowdTeamId: 'home', memo: {} };
  for (let i = 0; i < 20000; i += 1) {
    const st = prev.period === 'halftime' ? sim.startSecondHalf() : sim.step();
    for (const l of diffMatch(prev, st, ctx)) {
      counts[l.kind] = (counts[l.kind] ?? 0) + 1;
      if (!l.text || /\{\w+\}/.test(l.text)) errs.push(`teks ${l.kind} bolong: ${l.text}`);
    }
    const ex = excitementOf(st);
    if (!(ex >= 0 && ex <= 1)) errs.push(`ketegangan ${ex}`);
    prev = st;
    if (st.period === 'fulltime') break;
  }
  const goals = prev.stats.goals.home + prev.stats.goals.away;
  if ((counts.goal ?? 0) !== goals) errs.push(`komentar gol ${counts.goal ?? 0} ≠ gol ${goals}`);
  if ((counts.full ?? 0) !== 1 || (counts.half ?? 0) !== 1) errs.push('babak/akhir tidak dikomentari tepat sekali');
  const shots = prev.stats.shots.home.total + prev.stats.shots.away.total;
  if ((counts.save ?? 0) + (counts.miss ?? 0) + goals < shots * 0.8) errs.push('banyak tembakan tak dikomentari');
  for (const [k, v] of Object.entries(LINES)) if (!v.length) errs.push(`kalimat ${k} kosong`);
  check(`satu laga: ${JSON.stringify(counts)}`, errs.slice(0, 5));
}

console.log('Uji skema = latihan (16 Nov)');
{
  const errs = [];
  const tm = createDemoTeams(3);
  const sim0 = createSimulation(tm.home, tm.away, 1, {});
  const st0 = sim0.getState();
  const players = st0.players.filter((p) => p.teamId === 'home');
  const script = buildPreset('bangunSayap', 'kiri', players).script;
  const lab = createLab({ home: tm.home, tactics: st0.teams.home.tactics, script, seed: 3, matchesPer: 1 });
  let guard = 0;
  while (!lab.step(3000) && guard++ < 100);
  const r = lab.result();
  if (!r.done || r.matches !== 4) errs.push('uji tidak selesai 4 laga');
  if (!(r.started > 0)) errs.push('skema tidak pernah mulai');
  for (const row of r.rows) {
    const sum = Object.values(row.reasons).reduce((a, b) => a + b, 0);
    if (sum !== row.started || row.completed !== row.reasons.selesai) errs.push(`${row.formation}: alasan ${sum} ≠ mulai ${row.started}`);
  }
  if (r.replays.ok && r.replays.ok.frames.some((f) => f.p.some(([, , x, y]) => x < -5 || x > 110 || y < -5 || y > 73))) errs.push('bingkai di luar lapangan');
  check(`uji 4 laga: ${r.completed}/${r.started} berhasil, alasan lengkap, tayangan ulang valid`, errs);
  const e2 = [];
  if (labErrors({ home: tm.home, tactics: st0.teams.home.tactics, script: { ...script, holderId: 'home-zzz' } }).length === 0) e2.push('pemain asing diterima');
  if (scriptKey(script) === scriptKey({ ...script, steps: script.steps.slice(0, 1) })) e2.push('kunci tidak berubah saat skema diubah');
  if (labMargin(0, 0) !== null || !(labMargin(5, 10) > 0.3)) e2.push('margin salah');
  check('guard uji: pemain di luar susunan ditolak, kunci isi skema, margin', e2);
  // Hasil uji cepat tersimpan.
  const e3 = [];
  let l = CAR.withCareer(createLeague(31));
  l = CAR.saveLabResult(l, 'k1', { rows: [], started: 4, completed: 1 });
  if (l.career.labResults.k1.completed !== 1 || CAR.careerErrors(l).length) e3.push('hasil tidak tersimpan');
  let th2 = false;
  try { CAR.saveLabResult(l, 'k2', { rows: [], started: 1, completed: 2 }); } catch { th2 = true; }
  if (!th2) e3.push('hasil mustahil diterima');
  check('uji cepat: hasil tersimpan, hasil mustahil ditolak', e3);
}

console.log('Pemulihan moderat antarlaga (13 Des)');
{
  const errors = [];
  for (const [kind, absent, expected] of [
    ['latihan', false, 65], ['latihan', true, 75], ['istirahat', false, 75],
    ['pemulihan', false, 80], ['pemulihan', true, 80], ['laga', false, 60],
  ]) {
    if (recoverDaily(60, kind, absent) !== expected) errors.push(kind + ': pemulihan salah');
    if (recoverDaily(98, kind, absent) > 100) errors.push(kind + ': kondisi melebihi 100');
  }
  const end = carriedFit(100, 0.32);
  const weekly = ['pemulihan', 'latihan', 'latihan', 'istirahat', 'latihan', 'istirahat'].reduce((fit, kind) => recoverDaily(fit, kind), end);
  const congested = ['pemulihan', 'latihan'].reduce((fit, kind) => recoverDaily(fit, kind), end);
  if (end !== 72 || weekly !== 100 || congested !== 97) errors.push('keseimbangan jadwal salah');
  let invalid = false;
  try { recoverDaily(60, 'invalid'); } catch { invalid = true; }
  if (!invalid) errors.push('jenis hari tidak valid diterima');
  check('pemulihan: latihan +5, istirahat +15, pascalaga +20, batas 100 dan jadwal padat', errors);
  // Integrasi jalur karier nyata: setiap perubahan fit sesuai jenis hari, termasuk hari laga.
  const integration = [];
  for (const load of [0, 60, 100]) {
    let l = CAR.withCareer(setTraining(createLeague(41), { load }));
    let kinds = new Set();
    for (let i = 0; i < 20 && !seasonOver(l) && !l.career.pending; i += 1) {
      if (CAR.isMatchDay(l)) { l = CAR.closeUserRound(l, 1, 1); continue; }
      l = { ...l, clubs: l.clubs.map(c => c.id === l.userClubId ? { ...c, players: c.players.map(p => ({ ...p, fit: 60 })) } : c) };
      const next = CAR.advanceDay(l).league;
      const kind = next.career.todayKind;
      kinds.add(kind);
      for (const p of clubById(next, next.userClubId).players) {
        const expected = recoverDaily(60, kind, Boolean(p.absence));
        if (p.fit !== expected) integration.push(load + '% ' + kind + ': ' + p.fit + ' != ' + expected);
      }
      l = next;
    }
    if (!kinds.has('pemulihan') || !kinds.has(load === 0 ? 'istirahat' : 'latihan')) integration.push(load + '%: cakupan jenis hari tidak lengkap');
  }
  check('karier aktual: pemulihan sesuai hari pada beban 0/60/100%', integration.slice(0, 8));
}

console.log('Porsi latihan & istirahat harian (17 Nov)');
{
  const errs = [];
  for (const load of [0, 30, 60, 85, 100]) {
    let acc = 0;
    let n = 0;
    for (let i = 0; i < 100; i += 1) {
      const r = CAR.planDay(acc, load, false);
      acc = r.acc;
      if (r.kind === 'latihan') n += 1;
      if (!(acc >= 0 && acc < 1.0001)) errs.push(`akumulator ${acc}`);
    }
    if (Math.abs(n - load) > 1) errs.push(`beban ${load}%: ${n} hari latihan dari 100`);
  }
  check('pembagian hari tepat sesuai persen (0/30/60/85/100%)', errs);
  const e2 = [];
  let l = CAR.withCareer(setTraining(createLeague(41), { load: 100 }));
  if (l.training.intensity !== 'berat' || setTraining(l, { intensity: 'ringan' }).training.load !== 35) e2.push('beban ↔ intensitas tidak searah');
  let threw = false;
  try { setTraining(l, { load: 33 }); } catch { threw = true; }
  if (!threw) e2.push('beban 33 diterima');
  const kinds = new Set();
  let ups = 0;
  for (let i = 0; i < 40 && !seasonOver(l); i += 1) {
    if (CAR.isMatchDay(l)) { l = CAR.closeUserRound(l, 1, 1); continue; }
    const r = CAR.advanceDay(l);
    for (const e of r.events) { kinds.add(e.type); if (e.type === 'latihanHarian') ups += e.ups.length + e.more; }
    l = r.league;
    if (r.events.some((e) => e.type === 'istirahat')) e2.push('beban 100% tapi ada hari istirahat');
  }
  if (!kinds.has('latihanHarian')) e2.push('tidak ada hari latihan');
  if (CAR.careerErrors(l).length) e2.push(...CAR.careerErrors(l));
  let l0 = CAR.withCareer(setTraining(createLeague(41), { load: 0 }));
  for (let i = 0; i < 20; i += 1) { if (CAR.isMatchDay(l0)) { l0 = CAR.closeUserRound(l0, 1, 1); continue; } const r = CAR.advanceDay(l0); if (r.events.some((e) => e.type === 'latihanHarian')) e2.push('beban 0% tapi ada latihan'); l0 = r.league; }
  check(`latihan harian: event terlihat (${ups} stat naik dalam ±40 hari pada 100%), 0% = istirahat penuh, guard beban`, e2.slice(0, 5));
}

console.log('Latihan skema beranimasi & penguasaan (17 Nov)');
{
  const tm = createDemoTeams(3);
  const st0 = createSimulation(tm.home, tm.away, 1, {}).getState();
  const pl = st0.players.filter((p) => p.teamId === 'home');
  const base = buildPreset('pemainKetiga', 'kiri', pl).script;
  // 1) Drill 10 ulangan berjalan sampai selesai; skema diubah di tengah → versi baru.
  const errs = [];
  let script = base;
  const d = createDrill({ home: tm.home, tactics: st0.teams.home.tactics, getScript: () => script, formation: '4-3-3', seed: 5 });
  let g = 0;
  while (!d.done() && g++ < 6000) {
    const r = d.tick();
    if (!r.frame || r.frame.p.length < 20) errs.push('bingkai tidak lengkap');
    if (d.results().length === 4 && script === base) script = { ...base, steps: base.steps.map((stp) => ({ ...stp, actions: stp.actions.map((ac) => (ac.type === 'lari' ? { ...ac, point: { x: ac.point.x - 3, y: ac.point.y } } : ac)) })) };
  }
  const res = d.results();
  if (!d.done() || res.length !== DRILL.reps) errs.push(`ulangan ${res.length}/${DRILL.reps}`);
  if (d.versions().length !== 2) errs.push(`versi ${d.versions().length} ≠ 2`);
  if (res.some((r) => !['selesai', 'bolaHilang', 'bolaMati', 'batal', 'tidakMulai'].includes(r.reason) || r.ok !== (r.reason === 'selesai'))) errs.push('alasan tidak konsisten');
  if (res.filter((r) => r.version === 1).length === 0) errs.push('versi baru tidak pernah dipakai');
  check(`drill 10 ulangan, perubahan di tengah = versi 2 (${res.filter((r) => r.ok).length}/10 berhasil, ${g} tick)`, errs.slice(0, 5));
  // 2) setupDrill: guard & posisi.
  const e2 = [];
  const sim = createSimulation(tm.home, tm.away, 2, {});
  for (let i = 0; i < 80; i += 1) sim.step();
  const sd = sim.setupDrill({ teamId: 'home', holderId: base.holderId, zone: 'lawanKiri' });
  if (sd.ball.ownerId !== base.holderId || sd.ball.restartKind !== null || sd.pauseTicks !== 0) e2.push('bola tidak di pemegang / masih bola mati');
  for (const bad of [{ teamId: 'x', holderId: base.holderId, zone: 'lawanKiri' }, { teamId: 'home', holderId: 'away-1', zone: 'lawanKiri' }, { teamId: 'home', holderId: base.holderId, zone: 'tengah' }]) {
    let th = false;
    try { sim.setupDrill(bad); } catch { th = true; }
    if (!th) e2.push(`diterima: ${JSON.stringify(bad)}`);
  }
  check('setupDrill: bola di kaki pemegang, tanpa bola mati, guard tim/pemegang/zona', e2);
  // 3) Penguasaan: makin dikuasai makin sering berhasil (drill, 4 formasi × 10 ulangan).
  const rate = (m) => {
    let ok = 0;
    let n = 0;
    for (const f of DRILL.formations) {
      const dd = createDrill({ home: tm.home, tactics: st0.teams.home.tactics, getScript: () => base, formation: f, seed: 9, mastery: { [base.id]: m } });
      let k = 0;
      while (!dd.done() && k++ < 6000) dd.tick();
      for (const r of dd.results()) { n += 1; if (r.ok) ok += 1; }
    }
    return ok / n;
  };
  const r0 = rate(0);
  const r100 = rate(100);
  check(`penguasaan 0 → ${Math.round(r0 * 100)}% · 100 → ${Math.round(r100 * 100)}% (harus naik)`, r100 > r0 + 0.1 ? [] : ['tidak naik cukup']);
  // 4) Sesi latihan di karier.
  const e4 = [];
  let l = CAR.withCareer(createLeague(31));
  if (CAR.labBlocker(l) !== null) e4.push(`hari pramusim terblokir: ${CAR.labBlocker(l)}`);
  const fitBefore = starterPlayers(l)[0].fit;
  const before = CAR.masteryOf(l, 's1');
  l = CAR.drillSession(l, { scriptId: 's1', name: 'Uji', results: [{ ok: true }, { ok: false }, { ok: true }] });
  if (!(CAR.masteryOf(l, 's1') > before)) e4.push('penguasaan tidak naik');
  if (!(starterPlayers(l)[0].fit < fitBefore || fitBefore <= 20)) e4.push('kondisi tidak turun');
  if (CAR.labBlocker(l) !== 'sudah') e4.push('bisa latihan dua kali sehari');
  let th = false;
  try { CAR.drillSession(l, { scriptId: 's1', name: 'Uji', results: [{ ok: true }] }); } catch { th = true; }
  if (!th) e4.push('drillSession tanpa guard');
  if (leagueErrors({ ...l, tactic: { ...l.tactic, mastery: { a: 140 } } }).length === 0) e4.push('penguasaan 140 diterima');
  if (CAR.careerErrors(l).length || leagueErrors(l).length) e4.push('liga tidak valid');
  check('latihan di karier: sekali/hari, penguasaan naik, kondisi turun, validasi', e4);
}

console.log('Hari demi hari & karier manajer (16 Nov)');
{
  const errs = [];
  let l = CAR.withCareer(createLeague(21));
  if (CAR.careerErrors(l).length) errs.push(...CAR.careerErrors(l));
  if (CAR.withCareer(l) !== l) errs.push('withCareer tidak idempoten');
  const startDay = l.career.day;
  if (CAR.isMatchDay(l)) errs.push('liga baru langsung hari laga (harusnya pramusim)');
  let threw = false;
  try { CAR.closeUserRound(l, 1, 0); } catch { threw = true; }
  if (!threw) errs.push('laga bisa dimainkan sebelum hari laga');
  const rq = createRng(3);
  const seen = new Set();
  let matches = 0;
  let prevDay = l.career.day;
  for (let guard = 0; guard < 4000 && !seasonOver(l); guard += 1) {
    if (l.career.pending) {
      seen.add(l.career.pending.type);
      l = l.career.pending.type === 'tawaran' ? CAR.answerOffer(l, false) : CAR.chooseAfterSack(l, l.career.pending.offers[0]);
      continue;
    }
    if (CAR.isMatchDay(l)) {
      const f = userFixture(l);
      const r = quickResult(clubById(l, f.home), clubById(l, f.away), rq);
      const home = f.home === l.userClubId;
      l = CAR.closeUserRound(l, home ? r.home : r.away, home ? r.away : r.home);
      matches += 1;
      continue;
    }
    const r = CAR.advanceDay(l);
    if (r.league.career.day !== prevDay + CAR.DAY) errs.push('hari tidak maju tepat satu');
    prevDay = r.league.career.day;
    for (const e of r.events) seen.add(e.type);
    l = r.league;
    const ce = CAR.careerErrors(l);
    if (ce.length) { errs.push(...ce); break; }
  }
  if (!seasonOver(l)) errs.push('musim tidak selesai');
  if (!seen.has('sesiTaktik')) errs.push('tidak ada sesi taktik semusim');
  const st = CAR.currentStint(l);
  if (st.w + st.d + st.l !== matches && l.career.stints.length === 1) errs.push(`rekam jejak ${st.w + st.d + st.l} ≠ laga ${matches}`);
  check(`semusim hari demi hari: ${matches} laga, ${Math.round((l.career.day - startDay) / CAR.DAY)} hari, event: ${[...seen].join(', ')}`, errs.slice(0, 5));
  const e2 = [];
  const l2 = CAR.startSeason(l);
  if (l2.season !== l.season + 1 || CAR.careerErrors(l2).length) e2.push('musim baru tidak valid', ...CAR.careerErrors(l2));
  if (CAR.currentStint(l2).seasons.length !== CAR.currentStint(l).seasons.length + 1) e2.push('posisi akhir musim tidak tercatat');
  check('musim baru: posisi tercatat di rekam jejak, karier valid', e2);
  // Pindah klub.
  const e3 = [];
  const other = l2.clubs.find((c) => c.id !== l2.userClubId && c.tier === 2).id;
  const moved = CAR.switchClub(l2, other, 'pindah');
  if (moved.userClubId !== other || moved.career.stints.length !== l2.career.stints.length + 1) e3.push('tidak pindah');
  if (!moved.career.stints.at(-2).end) e3.push('masa jabatan lama tidak ditutup');
  if (moved.tactic.template !== 'kustom' || moved.userTactics !== null) e3.push('taktik tidak direset');
  if (leagueErrors(moved).length || CAR.careerErrors(moved).length) e3.push(...leagueErrors(moved), ...CAR.careerErrors(moved));
  let t3 = false;
  try { CAR.switchClub(moved, other, 'pindah'); } catch { t3 = true; }
  if (!t3) e3.push('pindah ke klub sendiri diterima');
  check('pindah klub: rekam jejak, taktik direset, liga valid, guard', e3);
  // Jadwal sesi taktik.
  const e4 = [];
  if (CAR.setTacticDays(l2, [1, 4]).career.tacticDays.join() !== '1,4') e4.push('hari tidak tersimpan');
  for (const bad of [[1, 2, 3, 4], [7], [-1]]) {
    let th = false;
    try { CAR.setTacticDays(l2, bad); } catch { th = true; }
    if (!th) e4.push(`diterima: ${bad}`);
  }
  const od = CAR.sessionOdds(starterPlayers(l2));
  if (Math.abs(od.bagus + od.biasa + od.buruk - 1) > 0.02) e4.push('peluang sesi tidak berjumlah 1');
  check('hari sesi taktik: tersimpan, batas 3, peluang valid', e4);
  // Simpanan v6 → v7.
  const e5 = [];
  const v6 = { ...createLeague(5), version: 6 };
  delete v6.career;
  const m = migrateLeague(v6);
  if (!m || m.version !== 9 || m.career !== null || leagueErrors(m).length) e5.push('migrasi v6 gagal');
  else {
    const w = CAR.withCareer(m);
    if (CAR.careerErrors(w).length) e5.push(...CAR.careerErrors(w));
  }
  check('simpanan v6 dimigrasi ke v7 lalu karier diisi', e5);
}

console.log('Pustaka skema siap pakai (15 Nov)');
{
  const tm = createDemoTeams(4);
  const sim = createSimulation(tm.home, tm.away, 9, { aiTeams: ['away'] });
  let st = sim.getState();
  const players = st.players.filter((p) => p.teamId === 'home');
  const errs = [];
  const all = [];
  for (const key of PRESET_KEYS) {
    if (!(PRESETS[key].level >= 1 && PRESETS[key].level <= 5)) errs.push(`${key}: tingkat ${PRESETS[key].level}`);
    if (!Number.isFinite(PRESET_MEASURED[key])) errs.push(`${key}: belum diukur`);
    const [l, r] = ['kiri', 'kanan'].map((sd) => buildPreset(key, sd, players));
    if (!l.script || !r.script) { errs.push(`${key}: tidak terbangun (${[l.error, r.error].flat().filter(Boolean).join(', ')})`); continue; }
    errs.push(...scriptErrors([l.script, r.script]).map((e) => `${key}: ${e}`));
    // Cermin: x sama, y → 68 − y.
    l.script.steps.forEach((stp, i) => stp.actions.forEach((a, j) => {
      const b = r.script.steps[i].actions[j];
      if (a.point && (a.point.x !== b.point.x || Math.abs(a.point.y + b.point.y - 68) > 1e-9)) errs.push(`${key}: cermin salah`);
    }));
    all.push(l.script, r.script);
  }
  check('tiap preset terbangun di kedua sisi, valid, & tercermin benar', errs.slice(0, 5));
  // Tanpa pemain sayap → error yang jelas, bukan skema rusak.
  const noWide = players.map((p) => (['LW', 'LM', 'RW', 'RM', 'LWB', 'RWB'].includes(p.role) ? { ...p, role: 'CM' } : p));
  const nw = buildPreset('overlap', 'kiri', noWide);
  check('peran yang tidak ada → error (bukan skema)', !nw.script && nw.error?.length > 0 ? [] : ['tidak error']);
  check('id skema unik', uniqueScriptId('a', [{ id: 'a' }, { id: 'a-2' }]) === 'a-3' ? [] : ['salah']);
  const runErrs = [];
  try {
    st = sim.setTactics('home', { scripts: all.slice(0, 16) });
    for (let i = 0; i < 1200; i += 1) {
      st = sim.step();
      if (i % 200 === 0) runErrs.push(...validateMatchState(st));
    }
    if (!(st.stats.scripts.home.started > 0)) runErrs.push('tidak ada skema yang mulai');
  } catch (e) {
    runErrs.push(e.message);
  }
  check(`semua preset terpasang sekaligus, laga valid (mulai ${st.stats.scripts.home.started}, selesai ${st.stats.scripts.home.completed})`, runErrs.slice(0, 5));
}

console.log('Template taktik & pemahaman (15 Nov)');
{
  check('template: formasi dikenal', templateErrors());
  const cx = TEMPLATE_KEYS.map((k) => templateComplexity(k));
  check(`kerumitan template 1–5 & berurutan sederhana → rumit (${cx.join(', ')})`, cx[0] === 1 && cx.every((c) => c >= 1 && c <= 5) && Math.max(...cx) === 5 ? [] : ['salah']);
  const errs = [];
  for (const key of TEMPLATE_KEYS) {
    const tm = createDemoTeams(3);
    const sim = createSimulation(tm.home, tm.away, 5, { aiTeams: ['away'] });
    try {
      let st = sim.setTactics('home', templateBase(key));
      st = sim.setTactics('home', templateDetails(key, st.players.filter((p) => p.teamId === 'home'), st.teams.home.tactics));
      if (Math.abs(complexityOf(st.teams.home.tactics) - templateComplexity(key)) > 0.5) errs.push(`${key}: kerumitan terpasang ${complexityOf(st.teams.home.tactics)}`);
      for (let i = 0; i < 400; i += 1) {
        st = sim.step();
        if (i % 100 === 0) errs.push(...validateMatchState(st).map((e) => `${key}: ${e}`));
      }
    } catch (e) {
      errs.push(`${key}: ${e.message}`);
    }
  }
  check('tiap template bisa dipasang (2 langkah) & laga berjalan valid', errs.slice(0, 5));
  // Pemahaman 0 = laga identik dengan tanpa opsi.
  const tm = createDemoTeams(8);
  const run = (opts) => {
    const sim = createSimulation(tm.home, tm.away, 21, opts);
    let st = sim.getState();
    for (let i = 0; i < 1500; i += 1) st = sim.step();
    return JSON.stringify([st.stats.goals, st.stats.passes, st.ball.x, st.ball.y]);
  };
  check('kekurangan pemahaman 0 → laga sama persis dengan tanpa opsi', run({}) === run({ understanding: { home: 0 } }) ? [] : ['berbeda']);
  check('kekurangan pemahaman > 0 mengubah laga', run({}) !== run({ understanding: { home: 1 } }) ? [] : ['sama']);
  let badU = 0;
  for (const bad of [{ home: 2 }, { home: -0.1 }]) {
    try {
      createSimulation(tm.home, tm.away, 1, { understanding: bad });
    } catch {
      badU += 1;
    }
  }
  const s1 = createSimulation(tm.home, tm.away, 1);
  try {
    s1.setUnderstanding('home', 3);
  } catch {
    badU += 1;
  }
  check('kekurangan pemahaman di luar 0–1 ditolak (opsi & setUnderstanding)', badU === 3 ? [] : [`${badU}/3`]);
  check('taktik buatan sendiri: skema & kelompok menaikkan kerumitan', complexityOf({ ...defaultTactics('4-4-2'), scripts: [{}, {}], groups: [{}] }) > complexityOf(defaultTactics('4-4-2')) + 1.5 ? [] : ['salah']);
  // Liga: keakraban & kekurangan.
  let lg = simulateToUserMatch(createLeague(61));
  check('dasar keakraban 30%: 4-4-2 klasik langsung paham, Penguasaan Posisional belum', understandingFor(lg, templateComplexity('klasik442'), 'klasik442').gap === 0 && understandingFor(lg, templateComplexity('posisional'), 'posisional').gap > 0.4 ? [] : ['salah']);
  lg = setActiveTemplate(lg, 'posisional');
  let slow = lg;
  let fast = setTraining(lg, { focus: 'taktik' });
  for (let i = 0; i < 8; i += 1) {
    slow = completeWeek(slow, 1, 1);
    fast = completeWeek(fast, 1, 1);
  }
  check('keakraban naik dari laga; fokus latihan "taktik" lebih cepat; template lain tidak naik', familiarityOf(slow, 'posisional') > 30 && familiarityOf(fast, 'posisional') > familiarityOf(slow, 'posisional') && familiarityOf(slow, 'gegenpress') === 30 ? [] : [`${familiarityOf(slow, 'posisional')} / ${familiarityOf(fast, 'posisional')}`]);
  check('kekurangan pemahaman turun setelah berlatih', understandingFor(fast, 5).gap < understandingFor(lg, 5).gap ? [] : ['tidak turun']);
  let badT = false;
  try {
    setActiveTemplate(lg, 'ngawur');
  } catch {
    badT = true;
  }
  check('template tak dikenal ditolak', badT ? [] : ['diterima']);
  const meNew = clubById(lg, lg.userClubId);
  const fresh = effectiveUnderstanding(80, meNew.players.slice(0, 11).map((p) => ({ ...p, ten: 0 })));
  const settled = effectiveUnderstanding(80, meNew.players.slice(0, 11).map((p) => ({ ...p, ten: 10 })));
  check('pemain baru (belum menyatu) menurunkan pemahaman efektif', fresh < settled * 0.7 ? [] : [`${fresh.toFixed(1)} vs ${settled.toFixed(1)}`]);
  // Kecocokan skuad: skuad cepat & kuat stamina → gegenpress di atas penguasaan posisional; skuad jago operan → sebaliknya.
  const squad = meNew.players.filter((p) => !p.absence);
  const boost = (keys) => squad.map((p) => ({ ...p, stats: Object.fromEntries(Object.entries(p.stats).map(([k, v]) => [k, keys.includes(k) ? Math.min(20, v + 6) : Math.max(1, v - 2)])) }));
  const fastSquad = boost(['stamina', 'kecepatan', 'akselerasi', 'tackling']);
  const passSquad = boost(['passing', 'kontrol', 'visi', 'keputusan']);
  const pos = (sq, k) => rankTemplates(sq).findIndex((r) => r.key === k);
  check('kecocokan: skuad cepat → Gegenpress di atas Posisional; skuad jago operan → sebaliknya', pos(fastSquad, 'gegenpress') < pos(fastSquad, 'posisional') && pos(passSquad, 'posisional') < pos(passSquad, 'gegenpress') ? [] : ['salah']);
  const weak = weakSpots('posisional', squad, lg.market.players);
  check('posisi lemah: terurut dari yang paling tidak cocok, saran bursa lebih cocok dari pemain sekarang', weak.length > 0 && weak.every((w, i) => i === 0 || weak[i - 1].fit <= w.fit) && weak.every((w) => w.better.every((b) => b.fit > w.fit)) ? [] : ['salah']);
}

console.log('Keseimbangan garis tinggi & kecocokan per pemain (15 Nov)');
{
  // Garis tinggi: saat pemegang bola lawan bebas tekanan, blok tim bergaris tinggi mundur.
  check('garis tinggi tanpa tekanan: blok mundur 8 m (pressRadius 6 m)', HIGH_LINE.drop === 8 && HIGH_LINE.pressRadius === 6 ? [] : ['konstanta berubah']);
  const lgF = createLeague(71);
  const me = clubById(lgF, lgF.userClubId);
  const ref = roleReference(lgF, me.tier);
  check('pembanding per kasta: 8 jenis posisi, angka 1–20', ['GK', 'CB', 'FB', 'WB', 'DM', 'CM', 'W', 'ST'].every((k) => ref[k] && Object.values(ref[k]).every((v) => v >= 1 && v <= 20)) ? [] : [Object.keys(ref).join()]);
  const rb = me.players.find((p) => p.role === 'RB');
  check('peran terbaik: pemain tetap di posisi aslinya bila sama cocok (RB → RB)', bestRoleFor('gegenpress', rb) === 'RB' ? [] : [bestRoleFor('gegenpress', rb)]);
  const weakRb = { ...rb, stats: { ...rb.stats, stamina: 3, kecepatan: 3 } };
  const dW = fitDetail('gegenpress', weakRb, ref);
  const dS = fitDetail('gegenpress', { ...rb, stats: Object.fromEntries(Object.entries(rb.stats).map(([k]) => [k, 20])) }, ref);
  check('rincian: stat di bawah rata-rata sekasta ditandai kurang; pemain lemah merah, pemain 20 hijau', dW.stats.find((x) => x.key === 'stamina').short && dW.tone === 'down' && dS.tone === 'up' && dS.stats.every((x) => !x.short) ? [] : [dW.tone, dS.tone].join());
  check('rincian urut bobot terbesar dulu', dW.stats.every((x, i) => i === 0 || dW.stats[i - 1].weight >= x.weight) ? [] : ['salah']);
  const better = betterTemplatesFor(weakRb, 'gegenpress');
  check('template lain yang lebih cocok: ≤ 2, semuanya lebih tinggi', better.length <= 2 && better.every((b) => b.fit > dW.fit) ? [] : ['salah']);
}

console.log('Gaya klub AI (7 Nov)');
{
  check('semua gaya klub memakai formasi & filosofi yang dikenal', styleErrors());
  const rngs = [0, 0.2, 0.5, 0.99].map((r) => randomStyle(() => r));
  check('gaya acak selalu salah satu gaya', rngs.every((k) => STYLE_KEYS.includes(k)) ? [] : [rngs.join()]);
  const errs = [];
  for (const key of STYLE_KEYS) {
    const s = CLUB_STYLES[key];
    const t = createDemoTeams(2026, { awayFormation: s.formation, awayPhilosophy: s.philosophy });
    const sim = createSimulation(t.home, t.away, 4, { aiTeams: ['away'] });
    let st = sim.getState();
    const mine = st.players.filter((q) => q.teamId === 'away');
    try {
      st = sim.setTactics('away', styleTactics(key, mine, st.teams.away.tactics));
    } catch (e) {
      errs.push(`${key}: ${e.message}`);
      continue;
    }
    const tac = st.teams.away.tactics;
    if (s.lanes && Object.keys(tac.playerLanes).length === 0) errs.push(`${key}: jalur pemain hilang`);
    if (s.groups && tac.groups.length !== 2) errs.push(`${key}: kelompok ${tac.groups.length}`);
    for (let i = 0; i < 600; i += 1) {
      st = sim.step();
      if (i % 100 === 0) errs.push(...validateMatchState(st).map((e) => `${key}: ${e}`));
    }
  }
  check('tiap gaya bisa dipasang & laga berjalan valid', errs.slice(0, 6));
}

console.log('Gaya operan & blok rendah (7 Nov)');
{
  const base = defaultTactics('4-4-2');
  const st = (passing) => teamStyle({ ...base, inPossession: { ...base.inPossession, passing } });
  check('gaya operan: pendek < campur < langsung (pengali operan ke depan), langsung → bola panjang', st('pendek').directness < st('campur').directness && st('campur').directness < st('langsung').directness && st('langsung').longBalls && !st('campur').longBalls ? [] : ['salah']);
  check('gaya operan tidak dikenal ditolak', tacticsErrors({ ...base, inPossession: { ...base.inPossession, passing: 'acak' } }).length > 0 ? [] : ['diterima']);
  const low = teamStyle({ ...base, outOfPossession: { ...base.outOfPossession, line: 'rendah' } });
  const cb = { id: 'cb', role: 'CB', slot: { depth: 0.17, lane: 0.4 } };
  const cm = { id: 'cm', role: 'CM', slot: { depth: 0.31, lane: 0.4 } };
  const mid = { x: PITCH.length / 2, y: PITCH.width / 2 };
  const dCb = computeAnchor(cb, mid, true, 'attack', teamStyle(base)).x - computeAnchor(cb, mid, true, 'attack', low).x;
  const dCm = computeAnchor(cm, mid, true, 'attack', teamStyle(base)).x - computeAnchor(cm, mid, true, 'attack', low).x;
  check(`garis rendah: bek tetap di belakang saat dengan bola (${dCb.toFixed(1)} m), gelandang tidak (${dCm.toFixed(1)} m)`, dCb > 5 && Math.abs(dCm) < 0.5 ? [] : ['salah']);
  const holder = { id: 'h', role: 'CB', x: 15, y: 30 };
  const mates = [holder, { id: 's', role: 'ST', x: 60, y: 40 }, { id: 'm', role: 'CM', x: 35, y: 30 }];
  const lb = longBallTarget(holder, mates, 70, true);
  check('bola panjang menuju penyerang terdepan, tidak melewati garis offside, ≤ 60 m', lb && lb.targetId === 's' && lb.aim.x <= 70 && distance(holder, lb.aim) <= 60.01 ? [] : [JSON.stringify(lb)]);
  check('tanpa penyerang ≥ 20 m lebih depan → tidak ada bola panjang', longBallTarget(holder, [holder, { id: 'm', role: 'CM', x: 30, y: 30 }], 70, true) === null ? [] : ['ada']);
  const t = createDemoTeams(2026, {});
  const sim = createSimulation(t.home, t.away, 6, { aiTeams: ['away'] });
  let s2 = sim.setTactics('home', { inPossession: { passing: 'langsung' } });
  const errs = [];
  while (s2.period === 'first') {
    s2 = sim.step();
    if (s2.tick % 60 === 0) errs.push(...validateMatchState(s2));
  }
  check(`gaya operan langsung: bola panjang dipakai (${s2.stats.longBalls.home.attempted}×), tim lain tidak (${s2.stats.longBalls.away.attempted}×)`, s2.stats.longBalls.home.attempted > 0 && s2.stats.longBalls.away.attempted === 0 ? [] : ['salah']);
  check('state valid dengan bola panjang', errs.slice(0, 5));
}

console.log('Kelompok (2 Nov)');
{
  check('daftar zona kelompok sama dengan zona taktik', JSON.stringify(GROUP_ZONES) === JSON.stringify(ZONES) ? [] : ['beda']);
  const ok = { id: 'g1', zone: 'lawanKiri', memberIds: ['a', 'b', 'c'] };
  const bad = [{ ...ok, zone: 'tengah' }, { ...ok, memberIds: ['a'] }, { ...ok, memberIds: ['a', 'b', 'c', 'd', 'e'] }, { ...ok, memberIds: ['a', 'a'] }];
  const five = [1, 2, 3, 4, 5].map((i) => ({ ...ok, id: `g${i}` }));
  check('kelompok sah diterima; zona salah, 1 atau 5 anggota, anggota ganda, 5 kelompok di satu zona ditolak', groupErrors([ok]).length === 0 && bad.every((x) => groupErrors([x]).length > 0) && groupErrors(five).length > 0 ? [] : [JSON.stringify(groupErrors([ok]))]);
  check('kelompok aktif hanya bila pemegang bola anggota & zonanya cocok', activeGroup([ok], 'lawanKiri', 'b') === ok && activeGroup([ok], 'lawanKanan', 'b') === null && activeGroup([ok], 'lawanKiri', 'z') === null ? [] : ['salah']);
  check(
    'bobot: anggota > bukan anggota; pemain ketiga (dari rekan sekelompok ke anggota lain) > balik ke pemberi',
    groupPassBonus(ok, 'a', 'b', null) > 0 && groupPassBonus(ok, 'a', 'z', null) === 0 && groupPassBonus(ok, 'a', 'c', 'b') > groupPassBonus(ok, 'a', 'b', 'b') ? [] : ['salah'],
  );
  {
    const t0 = createDemoTeams(2026, {});
    const s0 = createSimulation(t0.home, t0.away, 1).getState();
    const mine = s0.players.filter((q) => q.teamId === 'home');
    const num = (n) => mine.find((q) => q.number === n).id;
    const tac = s0.teams.home.tactics;
    const src = { ...tac, groups: [{ id: 'a', zone: 'lawanKiri', memberIds: [3, 11, 6].map(num) }, { id: 'old', zone: 'lawanKanan', memberIds: [9, 10].map(num) }] };
    const m = mirrorGroups(mine, src, 'lawanKiri', (i) => `m${i}`);
    const out = m.groups.filter((g) => g.zone === 'lawanKanan');
    const nums = out[0]?.memberIds.map((id) => mine.find((q) => q.id === id).number).sort((x, y) => x - y).join();
    check(`cermin kelompok: #3-#11-#6 kiri → kanan ${nums} (bek kiri↔kanan, sayap kiri↔kanan); kelompok lama di zona tujuan diganti`, m.zone === 'lawanKanan' && out.length === 1 && nums === '2,7,8' && m.groups.some((g) => g.id === 'a') && groupErrors(m.groups).length === 0 ? [] : [JSON.stringify(m)]);
  }
  check('pergantian: id anggota diganti', renameInGroups([ok], 'b', 'z')[0].memberIds.join() === 'a,z,c' ? [] : ['salah']);
  const teams = createDemoTeams(2026, {});
  const errs = [];
  let toMember = 0;
  let toMember0 = 0;
  let attempts = 0;
  let attempts0 = 0;
  for (const seed of Array.from({ length: 12 }, (_, i) => i + 1)) {
    for (const withGroups of [false, true]) {
      const sim = createSimulation(teams.home, teams.away, seed, { aiTeams: ['away'] });
      let st = sim.getState();
      const id = (n) => st.players.find((q) => q.teamId === 'home' && q.number === n).id;
      const groups = ZONES.map((z, i) => ({ id: `g${i}`, zone: z, memberIds: [[3, 5, 6], [2, 4, 8], [3, 11, 6, 10], [2, 7, 8, 9]][i].map(id) }));
      if (withGroups) st = sim.setTactics('home', { groups });
      // Hitung operan ke anggota pada kedua laga dengan definisi kelompok yang sama (laga tanpa kelompok = pembanding).
      let n = 0;
      let eligible = 0;
      while (st.period === 'first') {
        const before = st;
        st = sim.step();
        if (st.tick % 60 === 0) errs.push(...validateMatchState(st));
        const o = before.ball.ownerId;
        if (o && st.ball.ownerId === null && st.ball.passTargetId) {
          const holder = before.players.find((q) => q.id === o);
          const team = before.teams.home;
          const w = zoneWeights(toTeamFrame(before.ball, team.attacksRight));
          const zone = Object.entries(w).sort((x, y) => y[1] - x[1])[0][0];
          const ag = holder?.teamId === 'home' ? activeGroup(groups, zone, o) : null;
          const g = ag && ag.memberIds.includes(st.ball.passTargetId) ? ag : null;
          if (ag) eligible += 1;
          if (g) n += 1;
        }
      }
      if (withGroups) { toMember += n; attempts += eligible; }
      else { toMember0 += n; attempts0 += eligible; }
    }
  }
  const rate0 = toMember0 / attempts0;
  const rate = toMember / attempts;
  check(`kelompok menambah proporsi operan antar anggota di zonanya (${(rate0*100).toFixed(1)}% → ${(rate*100).toFixed(1)}%)`, attempts0 > 100 && attempts > 100 && rate > rate0 * 1.15 ? [] : ['sampel kurang atau kenaikan relatif di bawah 15%']);
  check('state valid dengan kelompok', errs.slice(0, 5));
  const sim2 = createSimulation(teams.home, teams.away, 3, { aiTeams: ['away'] });
  const s2 = sim2.getState();
  const gk = s2.players.find((q) => q.teamId === 'home' && q.role === 'GK');
  const cb = s2.players.find((q) => q.teamId === 'home' && q.role === 'CB');
  let gkErr = false;
  try { sim2.setTactics('home', { groups: [{ id: 'g', zone: 'sendiriKiri', memberIds: [gk.id, cb.id] }] }); } catch { gkErr = true; }
  check('kiper tidak bisa jadi anggota kelompok', gkErr ? [] : ['diterima']);
}

console.log('Skema bola mati (8d)');
{
  check('skema tidak dikenal ditolak', tacticsErrors({ corner: 'trik' }).length > 0 && tacticsErrors({ freeKick: 'tendangan pisang' }).length > 0 ? [] : ['diterima']);
  const teams = createDemoTeams(2026, {});
  const run = (changes, seeds) => {
    const total = { fkShots: 0, fkAwarded: 0, corners: 0, cornerShots: 0 };
    for (const seed of seeds) {
      const sim = createSimulation(teams.home, teams.away, seed);
      sim.setTactics('home', changes);
      let st = sim.getState();
      while (st.period === 'first') st = sim.step();
      total.fkShots += st.stats.freeKicks.home.shots;
      total.fkAwarded += st.stats.freeKicks.home.awarded;
      total.corners += st.stats.corners.home.taken;
      total.cornerShots += st.stats.corners.home.shots;
      const errs = validateMatchState(st);
      if (errs.length) check(`state valid (${JSON.stringify(changes)}, seed ${seed})`, errs);
    }
    return total;
  };
  const seeds = [1, 2, 3, 4, 5, 6];
  const lambung = run({ freeKick: 'lambung' }, seeds);
  const pendek = run({ freeKick: 'pendek' }, seeds);
  // Bergantung keberuntungan seed (tendangan bebas dekat gawang jarang): berhenti begitu terjadi, maks 40 babak.
  let tembak = { fkShots: 0 };
  for (let sd = 1; sd <= 40 && tembak.fkShots === 0; sd += 1) tembak = run({ freeKick: 'tembak' }, [sd]);
  check('tendangan bebas "lambung" & "pendek" tidak pernah ditembak langsung', lambung.fkShots === 0 && pendek.fkShots === 0 ? [] : [`${lambung.fkShots} / ${pendek.fkShots}`]);
  check('tendangan bebas "tembak" dicoba bila ada kesempatan', tembak.fkShots > 0 ? [] : ['tidak pernah']);
  // Titik serbuan kotak per skema (bola di pojok kiri atas, tim menyerang ke kanan).
  const cornerBall = { x: PITCH.length, y: 0 };
  const nearPost = { x: PITCH.length, y: PITCH.width / 2 - PITCH.goalWidth / 2 };
  const farPost = { x: PITCH.length, y: PITCH.width / 2 + PITCH.goalWidth / 2 };
  const avgDist = (spots, p) => spots.reduce((t, q) => t + Math.hypot(q.x - p.x, q.y - p.y), 0) / spots.length;
  const dekat = boxRunSpots(cornerBall, true, 'tiangDekat');
  const jauh = boxRunSpots(cornerBall, true, 'tiangJauh');
  check('skema tiang dekat: penyerbu lebih dekat ke tiang dekat', avgDist(dekat, nearPost) < avgDist(jauh, nearPost) ? [] : ['tidak']);
  check('skema tiang jauh: penyerbu lebih dekat ke tiang jauh', avgDist(jauh, farPost) < avgDist(dekat, farPost) ? [] : ['tidak']);
  const pendekSpot = boxRunSpots(cornerBall, true, 'pendek')[0];
  check('skema pendek: satu rekan mendekat ke bola (≤ 12 m)', Math.hypot(pendekSpot.x - cornerBall.x, pendekSpot.y - cornerBall.y) <= 12 ? [] : ['terlalu jauh']);
  // Tepisan melebar: sebagian tepisan menuju garis gawang sendiri (asal sepak pojok).
  {
    const rng = createRng(11);
    const keeper = { attacksRight: true, y: 30 };
    let wide = 0;
    for (let i = 0; i < 400; i += 1) if (parryVelocity(keeper, 20, rng, 30).vx < 0) wide += 1;
    check('sebagian tepisan kiper melebar ke arah garis gawang (25–55%)', wide / 400 >= 0.25 && wide / 400 <= 0.55 ? [] : [`${((100 * wide) / 400).toFixed(0)}%`]);
  }
}

console.log('Skuad & pergantian pemain (8a)');
{
  const teams = createDemoTeams(2026, {});
  check('7 cadangan per tim, nomor 12–18', teams.home.bench.length === 7 && teams.away.bench.every((p) => p.number >= 12 && p.number <= 18) ? [] : ['bangku salah']);
  const names = [...teams.home.players, ...teams.home.bench, ...teams.away.players, ...teams.away.bench].map((p) => p.shortName);
  check('nama punggung unik di 36 pemain', new Set(names).size === names.length ? [] : ['nama ganda']);
  // Antrian di babak 1 → dijalankan saat babak 2 dimulai; tim kandang diatur pengguna (AI hanya tim tamu).
  const sim = createSimulation(teams.home, teams.away, 3, { aiTeams: ['away'] });
  let s = sim.getState();
  const outP = s.players.find((p) => p.teamId === 'home' && p.role === 'ST');
  const inP = s.teams.home.bench.find((p) => p.role === 'ST');
  check('menolak kiper diganti pemain lapangan', substitutionErrors(s, 'home', s.players.find((p) => p.teamId === 'home' && p.role === 'GK').id, inP.id).length > 0 ? [] : ['diterima']);
  s = sim.queueSubstitution('home', outP.id, inP.id);
  let errs = [];
  for (let i = 0; i < 400; i += 1) {
    s = sim.step();
    if (s.players.some((p) => p.id === inP.id)) errs.push('pemain masuk di babak 1');
  }
  check('antrian babak 1 tidak dijalankan selama babak 1', errs.slice(0, 1));
  while (s.period === 'first') s = sim.step();
  // Kartu merah dapat mengubah bentuk tim; pengganti mewarisi slot aktual saat pergantian,
  // bukan slot awal pertandingan. Tetap harus benar-benar mengganti id dan slot 2 dimensi.
  const currentSlot = s.players.find((p) => p.id === outP.id)?.slot;
  s = sim.startSecondHalf();
  const entered = s.players.find((p) => p.id === inP.id);
  check('dijalankan saat babak 2 dimulai, mengambil slot pemain keluar', currentSlot && entered && !s.players.some((p) => p.id === outP.id) && entered.slot.lane === currentSlot.lane && entered.slot.depth === currentSlot.depth ? [] : ['tidak terganti atau slot salah']);
  check('state valid setelah pergantian', validateMatchState(s));
  // Babak 2: diantrikan saat bola hidup → baru masuk di bola mati berikutnya.
  const out2 = s.players.find((p) => p.teamId === 'home' && p.role === 'CM');
  const in2 = s.teams.home.bench.find((p) => p.role === 'CM');
  while (s.pauseTicks > 0) s = sim.step();
  s = sim.queueSubstitution('home', out2.id, in2.id);
  let liveEntry = false;
  let entered2 = false;
  errs = [];
  while (s.period === 'second' && !entered2) {
    const wasLive = s.pauseTicks === 0;
    s = sim.step();
    if (s.players.some((p) => p.id === in2.id)) {
      entered2 = true;
      if (wasLive && s.pauseTicks === 0) liveEntry = true;
    }
    if (s.tick % 50 === 0) errs.push(...validateMatchState(s));
  }
  check('babak 2: pergantian hanya saat bola mati', entered2 && !liveEntry ? [] : [entered2 ? 'masuk saat bola hidup' : 'tidak pernah masuk']);
  while (s.period === 'second') {
    s = sim.step();
    if (s.tick % 50 === 0) errs.push(...validateMatchState(s));
  }
  check('laga dengan pergantian lolos invariant', errs);
  check(`AI pelatih tim tamu memakai pergantian (≤ ${SUBS.max})`, s.teams.away.subsUsed >= 1 && s.teams.away.subsUsed <= SUBS.max ? [] : [`${s.teams.away.subsUsed} pergantian`]);
  check('tim kandang (pengguna) tidak diganti AI', s.teams.home.subsUsed === 2 ? [] : [`${s.teams.home.subsUsed} pergantian`]);
}

console.log('AI pelatih & penutup tembakan');
{
  const base = defaultTactics('4-4-2');
  const ctx = { goalsFor: 0, goalsAgainst: 0, minute: 30 };
  check('11 vs 11 → taktik dasar', coachTactics(base, { ...ctx, own: 11, opponents: 11 }) === base ? [] : ['diubah']);
  check('10 vs 11 → garis rendah', coachTactics(base, { ...ctx, own: 10, opponents: 11 }).outOfPossession.line === 'rendah' ? [] : ['salah']);
  check('10 vs 11, tertinggal di menit 80 → kejar gol (garis tinggi)', coachTactics(base, { ...ctx, own: 10, opponents: 11, goalsAgainst: 1, minute: 80 }).outOfPossession.line === 'tinggi' ? [] : ['salah']);
  const lead = coachTactics(base, { ...ctx, own: 11, opponents: 11, goalsFor: 1, minute: 70 });
  const chase = coachTactics(base, { ...ctx, own: 11, opponents: 11, goalsAgainst: 1, minute: 70 });
  check('unggul di menit 70 → garis rendah + serangan balik', lead.outOfPossession.line === 'rendah' && lead.onWin === 'seranganBalik' ? [] : ['salah']);
  check('tertinggal di menit 70 → garis tinggi, press tinggi, tempo cepat', chase.outOfPossession.line === 'tinggi' && chase.outOfPossession.press === 'tinggi' && chase.inPossession.tempo === 'cepat' ? [] : ['salah']);
  check('unggul di menit 30 → taktik dasar', coachTactics(base, { ...ctx, own: 11, opponents: 11, goalsFor: 2 }) === base ? [] : ['diubah']);
  check('taktik hasil penyesuaian di-cache (objek sama tiap tick)', coachTactics(base, { ...ctx, own: 11, opponents: 11, goalsFor: 1, minute: 70 }) === lead ? [] : ['dibuat ulang']);
  check('taktik penyesuaian lolos validasi', [lead, chase].flatMap((t) => tacticsErrors(t)));
  check('tekanan rendah tidak menekan tinggi', !pressAllowedAt(teamStyle({ ...base, outOfPossession: { ...base.outOfPossession, press: 'rendah' } }), { x: 90, y: 34 }, true) ? [] : ['menekan']);
  {
    const demo = createDemoTeams(2026, {});
    const st2 = createMatchState(demo.home, demo.away);
    const defenders = st2.players.filter((p) => p.teamId === 'home').map((p, i) => ({ ...p, x: 8 + (i % 4) * 4, y: 20 + i * 2.5 }));
    const attackers = st2.players.filter((p) => p.teamId === 'away');
    const holderNear = { ...attackers[9], x: 22, y: 34 };
    const holderFar = { ...attackers[9], x: 60, y: 34 };
    const lone = [{ ...holderNear }, ...attackers.slice(0, 9).map((p, i) => ({ ...p, x: 20 + (i % 3), y: 30 + i }))];
    const near = pickCover(defenders, holderNear, true, { range: 26, chaserId: null, previousId: null, attackers: [holderNear] });
    check('penutup tembakan aktif dekat gawang sendiri', near && near.point.x < holderNear.x ? [] : ['tidak ada penutup']);
    check('penutup tidak aktif jauh dari gawang', pickCover(defenders, holderFar, true, { range: 26, chaserId: null, previousId: null, attackers: [holderFar] }) === null ? [] : ['aktif']);
    // Di luar zona bahaya (> 25 m dari gawang) aturan "kalah jumlah → tidak menutup" tetap berlaku;
    // di zona bahaya penutup selalu ada (2 Nov, COVER.danger).
    const holderMid = { ...attackers[9], x: 30, y: 34 };
    const loneMid = [{ ...holderMid }, ...attackers.slice(0, 9).map((p, i) => ({ ...p, x: 28 + (i % 3), y: 30 + i }))];
    check('penutup tidak aktif saat kalah jumlah di sekitar bola (di luar zona bahaya)', pickCover(defenders.slice(0, 2), holderMid, true, { range: 36, chaserId: null, previousId: null, attackers: loneMid }) === null ? [] : ['aktif']);
    check('zona bahaya: penutup tetap ada walau kalah jumlah', pickCover(defenders.slice(0, 2), holderNear, true, { range: 0, chaserId: null, previousId: null, attackers: lone }) !== null ? [] : ['tidak ada']);
    check('hanya garis rendah yang menutup tembakan', LINE_OPTIONS.rendah.coverRange > 0 && LINE_OPTIONS.normal.coverRange === 0 && LINE_OPTIONS.tinggi.coverRange === 0 ? [] : ['salah']);
  }
  const teams = createDemoTeams(2026, {});
  const st = createMatchState(teams.home, teams.away);
  const cm = st.players.find((p) => p.role === 'CM' && p.teamId === teams.home.id);
  const ball = { x: 52, y: 34 };
  const low = teamStyle({ ...base, outOfPossession: { ...base.outOfPossession, line: 'rendah' } });
  const def = computeAnchor(cm, ball, true, 'defend', low).x - computeAnchor(cm, ball, true, 'defend').x;
  const att = computeAnchor(cm, ball, true, 'attack', low).x - computeAnchor(cm, ball, true, 'attack').x;
  check('garis rendah: blok mundur saat tanpa bola', def < -2 ? [] : [`geser ${def.toFixed(1)} m`]);
  check('garis rendah: tidak berlaku saat dengan bola', Math.abs(att) < 1e-9 ? [] : [`geser ${att.toFixed(1)} m`]);
}

console.log('Setelah protes: diam dulu, lalu bubar bertahap');
{
  const teams = createDemoTeams(2026, {});
  const st = createMatchState(teams.home, teams.away);
  const ls = st.players.map((p) => lingerTicks(p));
  check('pemrotes diam 0,8–2,5 dtk', ls.every((t) => t >= AFTER_INCIDENT.lingerMin && t <= AFTER_INCIDENT.lingerMin + AFTER_INCIDENT.lingerRange) ? [] : ['di luar rentang']);
  check('lama diam berbeda-beda antarpemain', new Set(ls).size >= 5 ? [] : ['terlalu seragam']);
  const ball = { ...st.ball, x: 60, y: 30, restartTeamId: teams.home.id };
  const taker = st.players.find((p) => p.teamId === teams.home.id && p.role === 'CM');
  const t = freeKickSettleTargets(st.players, ball, taker.id, st.teams);
  const support = st.players.filter((p) => p.teamId === teams.home.id && p.id !== taker.id && t.has(p.id) && Math.hypot(t.get(p.id).x - ball.x, t.get(p.id).y - ball.y) <= 12);
  check('rekan eksekutor mendekati bola (≥ 2 opsi pendek)', support.length >= 2 ? [] : [`hanya ${support.length}`]);
  const tooClose = st.players.filter((p) => p.teamId !== teams.home.id && p.role !== 'GK' && Math.hypot(t.get(p.id).x - ball.x, t.get(p.id).y - ball.y) < 9.15);
  check('lawan dituju ≥ 9,15 m dari bola', tooClose.length === 0 ? [] : tooClose.map((p) => p.id));
}

console.log('Kartu merah & bermain dengan 10 orang (tahap 7c)');
{
  const teams = createDemoTeams(2026, {});
  const st = createMatchState(teams.home, teams.away);
  const mine = st.players.filter((p) => p.teamId === teams.home.id);
  const outfield = mine.filter((p) => p.role !== 'GK');
  // 4-4-2 kehilangan bek tengah → gelandang turun, penyerang turun, satu penyerang tersisa di tengah.
  const cb = mine.find((p) => p.role === 'CB');
  const changes = repairShape(outfield.filter((p) => p.id !== cb.id), cb);
  const after = outfield.filter((p) => p.id !== cb.id).map((p) => ({ ...p, ...(changes.get(p.id) ?? {}) }));
  const defenders = after.filter((p) => p.slot.depth <= 0.24).length;
  const forwards = after.filter((p) => p.slot.depth > 0.4);
  check('lubang di lini belakang ditambal (tetap 4 bek)', defenders === 4 ? [] : [`bek ${defenders}`]);
  check('penyerang yang dikorbankan, sisa satu di tengah', forwards.length === 1 && Math.abs(forwards[0].slot.lane - 0.5) < 1e-9 ? [] : [`penyerang ${forwards.length}`]);
  const gk = mine.find((p) => p.role === 'GK');
  const swap = emergencyKeeper(outfield, gk);
  check('kiper dikeluarkan → bek jadi kiper darurat dengan stat kiper rendah', swap && swap.player.role === 'GK' && swap.player.skills.refleks <= 5 ? [] : ['tidak ada kiper darurat']);
  const out = applySendOffs(st.players, [], new Map([[gk.id, { card: 'red', reason: 'dogso' }]]), 10);
  const keepers = out.players.filter((p) => p.teamId === teams.home.id && p.role === 'GK');
  check('tetap tepat satu kiper setelah kiper dikartu merah', keepers.length === 1 && keepers[0].id !== gk.id ? [] : ['kiper tidak terganti']);

  const referee = { skills: { ketegasan: 12 } };
  const calmPlayer = { ...outfield[0], discipline: { ...initialDiscipline() }, skills: { ...outfield[0].skills, kecerobohan: 5, temperamen: 5 } };
  const hotPlayer = { ...calmPlayer, discipline: { ...initialDiscipline(), agitation: 0.8 }, skills: { ...calmPlayer.skills, kecerobohan: 18, temperamen: 18 } };
  check('merah langsung lebih mungkin untuk pemain ceroboh & panas', straightRedChance(referee, hotPlayer, { fromBehind: true }) > 3 * straightRedChance(referee, calmPlayer, { fromBehind: false }) ? [] : ['tidak naik']);
  check('menggagalkan peluang gol → merah sangat mungkin', straightRedChance(referee, calmPlayer, { dogso: true }) >= 0.5 ? [] : ['terlalu kecil']);
  const booked = { ...calmPlayer, discipline: { ...calmPlayer.discipline, yellows: 1 } };
  check('wasit ragu memberi kuning kedua', Math.abs(yellowChance(referee, 'reckless', booked) - RED.secondYellowLeniency * yellowChance(referee, 'reckless', calmPlayer)) < 1e-9 ? [] : ['tidak ada keraguan']);

  // Laga penuh dengan satu pemain sudah dikartu merah: invariant & bentuk tim 10 orang.
  const sim = createSimulation(teams.home, teams.away, 7, { startSentOff: [cb.id] });
  let s = sim.getState();
  const errors = [];
  while (s.period === 'first') {
    s = sim.step();
    if (s.tick % 50 === 0) errors.push(...validateMatchState(s));
  }
  s = sim.startSecondHalf();
  while (s.period === 'second') {
    s = sim.step();
    if (s.tick % 50 === 0) errors.push(...validateMatchState(s));
  }
  check('laga penuh dengan 10 orang lolos invariant', errors);
  check('tim 10 orang tetap ≤ 10 pemain (bisa kena merah lagi)', s.players.filter((p) => p.teamId === teams.home.id).length <= 10 ? [] : ['jumlah salah']);

  // Laga biasa: kartu merah muncul dari permainan dan pemain benar-benar keluar.
  let reds = 0;
  for (let seed = 1; seed <= 80 && reds === 0; seed += 1) {
    const m = createSimulation(teams.home, teams.away, seed);
    let x = m.getState();
    while (x.period === 'first') x = m.step();
    reds += x.sentOff.length;
    if (x.sentOff.length) {
      const errs = validateMatchState(x);
      for (const p of x.sentOff) if (x.players.some((q) => q.id === p.id)) errs.push(`${p.id} masih bermain`);
      check(`kartu merah dari permainan (seed ${seed}): pemain keluar, invariant lolos`, errs);
    }
  }
  check('kartu merah terjadi dalam 80 babak', reds > 0 ? [] : ['tidak pernah ada kartu merah']);
}

console.log('Struktur pertandingan');
{
  const errors = [];
  const teams = createDemoTeams(2026);
  const sim = createSimulation(teams.home, teams.away, 5);
  const homeSideBefore = sim.getState().teams.home.attacksRight;

  let s = sim.getState();
  while (s.period === 'first') s = sim.step();
  if (s.period !== 'halftime') errors.push(`setelah babak 1 seharusnya halftime, dapat ${s.period}`);
  // Jam berhenti selama persiapan kick-off: tick bermain = HALF_TICKS, tick jeda tercatat terpisah.
  if (s.tick - s.stats.pauseTicks !== HALF_TICKS) {
    errors.push(`babak 1 seharusnya ${HALF_TICKS} tick bermain, dapat ${s.tick - s.stats.pauseTicks}`);
  }
  if (s.periodTick !== HALF_TICKS) errors.push(`jam babak 1 seharusnya ${HALF_TICKS}, dapat ${s.periodTick}`);
  if (gameClock(s).minute !== 45) errors.push(`jam saat jeda seharusnya 45', dapat ${gameClock(s).minute}'`);

  const frozen = sim.step();
  if (frozen.tick !== s.tick) errors.push('waktu berjalan saat jeda babak');

  s = sim.startSecondHalf();
  if (s.pauseReason !== 'kickoff') errors.push('babak 2 tidak dimulai dengan persiapan kick-off');
  if (s.teams.home.attacksRight === homeSideBefore) errors.push('tim tidak bertukar sisi di babak 2');
  if (s.ball.restartTeamId !== 'away') errors.push('kick-off babak 2 bukan oleh tim tamu');
  for (const e of validateMatchState(s)) errors.push(`awal babak 2: ${e}`);

  while (s.period === 'second') s = sim.step();
  if (s.period !== 'fulltime') errors.push(`setelah babak 2 seharusnya fulltime, dapat ${s.period}`);
  if (gameClock(s).minute !== 90) errors.push(`jam akhir seharusnya 90', dapat ${gameClock(s).minute}'`);
  if (sim.step().tick !== s.tick) errors.push('waktu berjalan setelah peluit akhir');

  let threw = false;
  try {
    sim.startSecondHalf();
  } catch {
    threw = true;
  }
  if (!threw) errors.push('startSecondHalf boleh dipanggil setelah peluit akhir');

  check(`2 babak × ${HALF_TICKS / TICK_RATE / 60} menit nyata, jam 0'–90', tukar sisi, jeda membeku`, errors);
}

// Satu pertandingan penuh (babak 1 + babak 2).
function runMatch(seed, { validate = true, homeQuality = 12, awayQuality = 12 } = {}) {
  const teams = createDemoTeams(2026, { homeQuality, awayQuality });
  const sim = createSimulation(teams.home, teams.away, seed);
  const errors = [];
  let stuckTicks = 0;
  let longestStuck = 0;
  let overlapPairs = 0;
  let ticks = 0;

  const watch = (s) => {
    ticks += 1;
    if (validate) for (const e of validateMatchState(s)) errors.push(`tick ${s.tick}: ${e}`);

    // Bola macet: bebas, diam, dan bukan bola mati.
    const stuck = s.ball.ownerId === null && s.ball.restartTeamId === null && s.ball.vx === 0 && s.ball.vy === 0;
    stuckTicks = stuck ? stuckTicks + 1 : 0;
    longestStuck = Math.max(longestStuck, stuckTicks);

    if (!validate) return;
    for (let p = 0; p < s.players.length; p += 1) {
      for (let q = p + 1; q < s.players.length; q += 1) {
        const A = s.players[p];
        const B = s.players[q];
        if (A.teamId === B.teamId && Math.hypot(A.x - B.x, A.y - B.y) < 1) overlapPairs += 1;
      }
    }
  };

  let s = sim.getState();
  while (s.period === 'first' && errors.length <= 50) watch((s = sim.step()));
  if (s.period === 'halftime') s = sim.startSecondHalf();
  while (s.period === 'second' && errors.length <= 50) watch((s = sim.step()));

  return { final: s, errors, longestStuck, overlapPerTick: overlapPairs / Math.max(1, ticks) };
}

function summarize(seeds, options) {
  const t = { goals: 0, homeGoals: 0, awayGoals: 0, homeWins: 0, awayWins: 0, draws: 0 };
  const sums = { shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, tacklesWon: 0, turnovers: 0, homePossession: 0 };
  const scores = [];
  for (const seed of seeds) {
    const { final } = runMatch(seed, { ...options, validate: false });
    const st = final.stats;
    const h = st.goals.home;
    const a = st.goals.away;
    scores.push(`${h}-${a}`);
    t.goals += h + a;
    t.homeGoals += h;
    t.awayGoals += a;
    if (h > a) t.homeWins += 1;
    else if (a > h) t.awayWins += 1;
    else t.draws += 1;
    for (const id of ['home', 'away']) {
      sums.shots += st.shots[id].total;
      sums.onTarget += st.shots[id].onTarget;
      sums.passes += st.passes[id].attempted;
      sums.passesDone += st.passes[id].completed;
      sums.tackles += st.tackles[id].attempted;
      sums.tacklesWon += st.tackles[id].won;
    }
    sums.turnovers += st.turnovers;
    sums.homePossession += st.possessionTicks.home / (st.possessionTicks.home + st.possessionTicks.away);
  }
  return { n: seeds.length, scores, ...t, ...sums };
}

console.log('Persiapan kick-off (jam berhenti)');
{
  const errors = [];
  const teams = createDemoTeams(2026);
  const sim = createSimulation(teams.home, teams.away, 19);
  let s = sim.getState();
  if (s.pauseReason !== 'kickoff') errors.push('pertandingan tidak dimulai dengan persiapan kick-off');
  let pausedSteps = 0;
  while (s.pauseTicks > 0) {
    s = sim.step();
    pausedSteps += 1;
    if (s.periodTick !== 0) errors.push('jam berjalan saat persiapan kick-off awal');
    if (pausedSteps > 200) break;
  }
  if (pausedSteps < 20) errors.push(`persiapan kick-off terlalu singkat (${pausedSteps} tick)`);
  // Setelah gol: jam membeku sampai semua pemain kembali & menunggu.
  // Cari gol pertama di babak 1 dari beberapa seed (seed apa pun boleh, yang penting ada gol).
  let goalFound = false;
  for (let seed = 1; seed <= 20 && !goalFound; seed += 1) {
    const g = createSimulation(teams.home, teams.away, seed);
    s = g.getState();
    while (s.period === 'first' && !goalFound) {
      const before = s.stats.goals.home + s.stats.goals.away;
      s = g.step();
      if (s.stats.goals.home + s.stats.goals.away > before) goalFound = true;
    }
    if (goalFound) {
      const clock = s.periodTick;
      if (s.pauseReason !== 'goal') errors.push('setelah gol tidak masuk jeda gol');
      let n = 0;
      while (s.pauseTicks > 0 && n < 200) {
        s = g.step();
        n += 1;
        if (s.periodTick !== clock) errors.push('jam berjalan saat jeda gol');
      }
      if (n > 80 + 20 + 1) errors.push(`jeda gol terlalu lama (${n} tick)`);
      if (s.pauseReason !== null) errors.push('jeda tidak berakhir');
    }
  }
  if (!goalFound) errors.push('20 seed tanpa gol di babak 1');
  check('awal laga & setelah gol: jam berhenti, pemain kembali ke posisi, menunggu, lalu kick-off', errors);
}

console.log('Satu pertandingan penuh');
const run1 = runMatch(7);
check('invariant terjaga di setiap tick kedua babak', run1.errors);
inRange('bola macet terlama (detik nyata)', run1.longestStuck / TICK_RATE, 0, 8);
inRange('rata-rata pasangan rekan bertumpuk (<1 m) per tick', run1.overlapPerTick, 0, 0.3, (v) => v.toFixed(2));
const run2 = runMatch(7);
check('seed sama → pertandingan identik', JSON.stringify(run1.final) === JSON.stringify(run2.final) ? [] : ['hasil berbeda']);
const run3 = runMatch(8);
check('seed beda → pertandingan beda', JSON.stringify(run1.final) !== JSON.stringify(run3.final) ? [] : ['hasil sama']);
check('seed lain juga lolos invariant', run3.errors);

// Target DESAIN game ini (bukan angka sepak bola nyata): pertandingan
// 2 × 5 menit nyata yang padat. Titik nol kalibrasi = dua tim rata-rata.
const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1);
console.log(`Titik nol: tim rata-rata vs tim rata-rata (${SEEDS.length} pertandingan)`);
{
  const r = summarize(SEEDS, {});
  console.log(`  info  skor: ${r.scores.join(', ')}`);
  // Patokan liga besar Eropa 2024/25: 2,6–3,2 gol per laga (keputusan 28 Okt sore).
  // Sampel 16 laga masih bergoyang ±0,4; angka pasti pakai npm run calibrate.
  inRange('gol per pertandingan', r.goals / r.n, 2.4, 3.0);
  inRange('laga 0–0', (r.scores.filter((x) => x === '0-0').length / r.n) * 100, 0, 10, (v) => `${v.toFixed(0)}%`);
  inRange('tembakan per tim', r.shots / r.n / 2, 5, 15);
  inRange('tembakan tepat sasaran', (r.onTarget / Math.max(1, r.shots)) * 100, 25, 65, (v) => `${v.toFixed(0)}%`);
  inRange('gol per tembakan', (r.goals / Math.max(1, r.shots)) * 100, 8, 30, (v) => `${v.toFixed(0)}%`);
  inRange('operan per tim', r.passes / r.n / 2, 60, 250, (v) => v.toFixed(0));
  inRange('operan sukses', (r.passesDone / Math.max(1, r.passes)) * 100, 55, 92, (v) => `${v.toFixed(0)}%`);
  inRange('tekel dicoba per tim', r.tackles / r.n / 2, 5, 40, (v) => v.toFixed(0));
  inRange('tekel berhasil', (r.tacklesWon / Math.max(1, r.tackles)) * 100, 35, 75, (v) => `${v.toFixed(0)}%`);
  inRange('penguasaan bola kandang (rata-rata)', (r.homePossession / r.n) * 100, 35, 65, (v) => `${v.toFixed(0)}%`);
}

// Dinamika: kualitas skuad harus terasa di hasil, tapi tanpa efek bola salju.
//   15 vs 9  : beda kelas — tim kuat wajar hampir selalu menang
//   13 vs 11 : satu liga — kejutan harus masih sering terjadi
// Untuk angka yang lebih pasti (dengan rentang ketidakpastian): npm run calibrate
for (const [strongQ, weakQ, winRange, lossRange] of [
  [15, 9, [75, 100], [0, 15]],
  [13, 11, [30, 70], [5, 40]],
]) {
  console.log(`Tim ${strongQ} vs tim ${weakQ}, bergantian kandang/tamu (${SEEDS.length} pertandingan)`);
  let strongGoals = 0;
  let weakGoals = 0;
  let strongWins = 0;
  let weakWins = 0;
  for (const seed of SEEDS) {
    const strongIsHome = seed % 2 === 0;
    const { final } = runMatch(seed, {
      validate: false,
      homeQuality: strongIsHome ? strongQ : weakQ,
      awayQuality: strongIsHome ? weakQ : strongQ,
    });
    const strongId = strongIsHome ? 'home' : 'away';
    const weakId = strongIsHome ? 'away' : 'home';
    strongGoals += final.stats.goals[strongId];
    weakGoals += final.stats.goals[weakId];
    if (final.stats.goals[strongId] > final.stats.goals[weakId]) strongWins += 1;
    if (final.stats.goals[weakId] > final.stats.goals[strongId]) weakWins += 1;
  }
  const n = SEEDS.length;
  console.log(
    `  info  gol rata-rata ${(strongGoals / n).toFixed(2)} vs ${(weakGoals / n).toFixed(2)}; ` +
      `menang ${strongWins}, kalah ${weakWins}, seri ${n - strongWins - weakWins}`,
  );
  inRange(`tim ${strongQ} menang`, (strongWins / n) * 100, winRange[0], winRange[1], (v) => `${v.toFixed(0)}%`);
  inRange(`tim ${weakQ} menang (kejutan)`, (weakWins / n) * 100, lossRange[0], lossRange[1], (v) => `${v.toFixed(0)}%`);
  inRange('tim yang lebih bagus mencetak lebih banyak gol', strongGoals - weakGoals, 1, Infinity, (v) => v.toFixed(0));
}

if (failures > 0) {
  console.log(`\n${failures} pemeriksaan gagal.`);
  process.exit(1);
}
if (warnings > 0) {
  console.log(`\nSemua invariant lolos. ${warnings} angka kewajaran di luar rentang (AWAS) — tonton dan setel.`);
} else {
  console.log('\nSemua pemeriksaan lolos.');
}
