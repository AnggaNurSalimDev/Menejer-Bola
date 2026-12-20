// Simulasi pertandingan: memegang state dan angka acak ber-seed,
// lalu memajukan semuanya satu tick setiap kali step() dipanggil.
// Tidak tahu apa-apa soal tampilan — bisa dijalankan di Node.
//
// Urutan satu tick:
//   0. Kalau sedang jeda setelah gol: pemain kembali ke posisi kick-off, selesai.
//   1. Duel & keputusan pemegang bola: ditekel? kalau tidak, tembak / oper / giring.
//   2. Setiap tim menunjuk satu pemain untuk menjemput/menekan bola.
//   3. Setiap pemain mendapat tugas & target, lalu tubuhnya bergerak.
//   4. Bola bergerak: menempel di kaki pemegang, atau menggelinding lalu dicek:
//      siapa yang menyentuhnya, gol, atau keluar lapangan.
//   5. Statistik dicatat.

import { createRng } from './rng.js';
import { INJURY, injuryChance, rollSeverity } from './injury.js';
import { bumpPlayerStat, ASSIST_TICKS } from './playerStats.js';
import {
  createMatchState,
  createInitialBall,
  slotToPitch,
  validateMatchState,
  emptyTeamRoles,
  gameClock,
  kickoffPause,
  setPiecePause,
} from './state.js';
import {
  DT,
  TICK_RATE,
  DECISION_INTERVAL_TICKS,
  KICK_COOLDOWN_TICKS,
  HALF_TICKS,
  MAX_RETURN_TICKS,
  SETTLE_DISTANCE,
  SETTLE_SPEED,
  KICKOFF_WAIT_TICKS,
  MAX_INCIDENT_TICKS,
} from './constants.js';
import { blunder, normalizeStat } from './skill.js';
import { getPhilosophy } from './philosophy.js';
import {
  PITCH,
  clampToPitch,
  distance,
  forwardOf,
  isInsidePitch,
  isBetweenPosts,
  insideOwnPenaltyArea,
} from './pitch.js';
import { rollBall, MAX_KICK_SPEED, passSpeedForDistance } from './ball.js';
import { computeAnchor } from './shape.js';
import { stepBody } from './movement.js';
import { pickChaser, pickPresser, pickCover, reachTime } from './roles.js';
import { evaluatePassOptions, dribbleTarget, shotLaneBlocker } from './passing.js';
import { evaluateShot, shotVelocity, shotSpeedFor, goalAngle, SCREEN, rangeSpreadScale } from './shooting.js';
import {
  pickTackler,
  tackleSuccessChance,
  looseBallVelocity,
  BEATEN_COOLDOWN_TICKS,
  SUCCESS_COOLDOWN_TICKS,
} from './tackle.js';
import { findController } from './touch.js';
import { assignMarks, blendTowardMark, BACK_LINE_ROLES } from './marking.js';
import { catchChance, parryVelocity, isKeeperHandling, wideDeflection } from './keeper.js';
import {
  initialCondition,
  drainEnergy,
  driftConfidence,
  recoverAtHalftime,
  applyConfidenceEvent,
  CONFIDENCE_EVENTS,
  blunderScale,
  effectiveProfile,
  progressWeightScale,
  shotThresholdScale,
  physicalScale,
  instinctShotScale,
} from './condition.js';
import {
  foulChance,
  callChance,
  yellowChance,
  isFromBehind,
  isLastMan,
  advantageApplies,
  cautionScale,
  boxAttemptScale,
  raiseAgitation,
  calmDown,
  AGITATION,
  resolveIncident,
  INCIDENT,
  isDogso,
  straightRedChance,
} from './fouls.js';
import { applySendOffs, stepSentOff, stillLeaving, SENDOFF } from './sendoff.js';
import {
  createOfficials,
  stepOfficials,
  assistantFor,
  offsideReferenceX,
  flagChance,
  ASSISTANT,
} from './officials.js';
import {
  GRAVITY,
  CROSS_BLOCK,
  CROSS,
  AERIAL,
  isAirborne,
  airStep,
  heightAt,
  aerialCandidates,
  resolveAerial,
  keeperCatchChance,
  crossVelocity,
  headerShotVelocity,
  headerClearVelocity,
  headerKnockVelocity,
  inHeaderShotRange,
  overTopVelocity,
} from './aerial.js';
import {
  offsideLine,
  isOffside,
  clampOnside,
  onsideMarginFor,
  toShoulder,
  SHOULDER_ROLES,
  isBreakaway,
  pickRunner,
  RUN_MAX_TICKS,
  RUN_COOLDOWN_TICKS,
  RUN_START_CHANCE,
  overTopPoint,
  LONG_BALL,
  longBallTarget,
  switchTarget,
  SWITCH,
} from './attack.js';
import { hash01 } from './scuffle.js';
import { SCRIPT, tryStartScript, advanceScript } from './scripts.js';
import { activeGroup, groupPassBonus } from './groups.js';
import {
  applyTactics,
  MAX_CROSS_CHANCE,
  teamStyle,
  pressAllowedAt,
  coachTactics,
  blendStep,
  zonedSlot,
  zoneWeights,
  toTeamFrame,
  minCostAssignment,
  reslotTeam,
  TRANSITION,
} from './tactics.js';
import {
  queueSubstitution as queueSub,
  cancelSubstitution as cancelSub,
  applySubstitutions,
  aiSubstitutions,
  substitutionErrors,
  hasSubWindow,
  roleLine,
} from './substitution.js';
import { scuffleTargets, scuffleRefereeSpot, protestTarget, assignScuffleStyles, SCUFFLE_MOVE, PROTEST_MOVE } from './scuffle.js';

// Pemegang bola
// Tempo padat (pertandingan 2 × 5 menit): bola dilepas dalam 0,5–1,5 detik.
const HOLD_MIN_TICKS = 5;
const HOLD_MAX_TICKS = 13;
const MIN_HOLD_TICKS = 3; // setelah tempo & Keputusan, tetap butuh sentuhan
const KEEPER_HOLD_MIN_TICKS = 5;
const KEEPER_HOLD_MAX_TICKS = 10;
const FORCED_PASS_TICKS = 23; // terlalu lama tanpa opsi aman → oper yang terbaik saja
const PRESSURE_RADIUS = 3; // meter
const PRESSURED_MIN_TICKS = 4; // ditekan pun, pemain butuh sejenak untuk melepas operan
const PRESSURED_FORCED_TICKS = 8;
const SHOT_MIN_TICKS = 2; // butuh sentuhan persiapan sebelum menembak
const RUN_SPOT_MIN_TICKS = 2; // butuh sentuhan persiapan sebelum mengirim umpan terobosan
const OVER_TOP_CHANCE = 0.6; // per keputusan saat lambungan ke belakang garis tersedia
const BREAKAWAY_SHOOT_DISTANCE = 14; // meter: lolos satu lawan satu, tembak dari sini
const BIG_CHANCE_DISTANCE = 16; // meter: tembakan sedekat ini = peluang besar (uji Ketenangan)
const BREAKAWAY_SPEED_SCALE = 0.9; // menggiring hampir dengan kecepatan penuh
const BREAKAWAY_AIM_DEPTH = 6; // meter di depan gawang lawan
const DRIBBLE_SPEED_SCALE = 0.75;
const BALL_AHEAD_OF_FEET = 0.6; // meter

// Penghindaran rekan
const SEPARATION_RADIUS = 4; // meter
const SEPARATION_STRENGTH = 0.8;

// Bola mati diletakkan sedikit di dalam garis.
const RESTART_INSET = 0.5;

function cloneStats(stats) {
  const perTeam = (obj) => Object.fromEntries(Object.entries(obj).map(([id, v]) => [id, { ...v }]));
  return {
    possessionTicks: { ...stats.possessionTicks },
    passes: perTeam(stats.passes),
    shots: perTeam(stats.shots),
    goals: { ...stats.goals },
    tackles: perTeam(stats.tackles),
    saves: perTeam(stats.saves),
    heavyTouches: { ...stats.heavyTouches },
    blocks: { ...stats.blocks },
    offsides: { ...stats.offsides },
    clearances: { ...stats.clearances },
    crosses: perTeam(stats.crosses),
    overTop: perTeam(stats.overTop),
    longBalls: perTeam(stats.longBalls),
    switches: perTeam(stats.switches),
    scripts: perTeam(stats.scripts),
    groups: perTeam(stats.groups),
    scriptById: Object.fromEntries(Object.entries(stats.scriptById ?? {}).map(([t, m]) => [t, Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { ...v }]))])),
    headers: perTeam(stats.headers),
    longShots: perTeam(stats.longShots),
    aerialsWon: { ...stats.aerialsWon },
    turnovers: stats.turnovers,
    outOfPlay: stats.outOfPlay,
    pauseTicks: stats.pauseTicks,
    offsideMissed: { ...stats.offsideMissed },
    offsideWrong: { ...stats.offsideWrong },
    fouls: { ...stats.fouls },
    foulsUnseen: { ...stats.foulsUnseen },
    advantages: { ...stats.advantages },
    yellows: { ...stats.yellows },
    secondYellows: { ...stats.secondYellows },
    freeKicks: perTeam(stats.freeKicks),
    penalties: perTeam(stats.penalties),
    protests: { ...stats.protests },
    dissentYellows: { ...stats.dissentYellows },
    scuffleYellows: { ...stats.scuffleYellows },
    reds: { ...stats.reds },
    injuries: { ...(stats.injuries ?? Object.fromEntries(Object.keys(stats.reds).map((k) => [k, 0]))) },
    straightReds: { ...stats.straightReds },
    scuffleReds: { ...stats.scuffleReds },
    corners: Object.fromEntries(Object.entries(stats.corners).map(([k, v]) => [k, { ...v }])),
    subs: { ...stats.subs },
    scuffles: stats.scuffles,
  };
}

function facingOf(player) {
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 0.5) return { x: player.vx / speed, y: player.vy / speed };
  return { x: player.attacksRight ? 1 : -1, y: 0 };
}

function ballAtFeet(player) {
  const facing = facingOf(player);
  return clampToPitch({
    x: player.x + facing.x * BALL_AHEAD_OF_FEET,
    y: player.y + facing.y * BALL_AHEAD_OF_FEET,
  });
}

function nearestDistance(point, others) {
  let best = Infinity;
  for (const other of others) best = Math.min(best, distance(point, other));
  return best;
}

// Dorong target menjauh dari rekan yang terlalu dekat, supaya tidak saling tumpuk.
function applySeparation(target, player, players) {
  let pushX = 0;
  let pushY = 0;
  for (const other of players) {
    if (other.id === player.id || other.teamId !== player.teamId) continue;
    const dx = player.x - other.x;
    const dy = player.y - other.y;
    const d = Math.hypot(dx, dy);
    if (d >= SEPARATION_RADIUS) continue;

    const push = (SEPARATION_RADIUS - d) * SEPARATION_STRENGTH;
    if (d < 1e-6) {
      // Posisi persis sama: pisahkan dengan arah tetap berdasarkan nomor, supaya tetap deterministik.
      pushY += player.number > other.number ? push : -push;
    } else {
      pushX += (dx / d) * push;
      pushY += (dy / d) * push;
    }
  }
  return clampToPitch({ x: target.x + pushX, y: target.y + pushY });
}

// Konteks kondisi satu pemain di tick ini (tahap 6): tertinggal? menit? ditekan?
// match = { goals, minute, teamIds }
function conditionContext(player, players, match, extra = {}) {
  const opponentTeamId = match.teamIds.find((id) => id !== player.teamId);
  let pressured = false;
  for (const o of players) {
    if (o.teamId !== player.teamId && distance(o, player) < PRESSURE_RADIUS) {
      pressured = true;
      break;
    }
  }
  return {
    trailing: match.goals[player.teamId] < match.goals[opponentTeamId],
    minute: match.minute,
    pressured,
    understanding: match.understanding?.[player.teamId] ?? 0,
    homeVenue: match.venueTeamId === player.teamId,
    ...extra,
  };
}

// ---- Sapuan panik (permintaan 28 Okt) --------------------------------------
// Tim tertinggal + bek punya catatan blunder + bola di separuh sendiri:
// bek cenderung langsung membuang bola jauh ke depan, sering ke luar lapangan.
// Makin rendah percaya diri dan Ketenangan-nya, makin sering panik.
const PANIC_ROLES = Object.freeze(['CB', 'LB', 'RB', 'DM']);
const PANIC_MIN_BLUNDERS = 1;
const PANIC_DECISION_TICK = 2; // diputuskan sekali per penguasaan, setelah satu sentuhan
const PANIC_BASE_CHANCE = 0.15;
const PANIC_EXTRA_CHANCE = 1.2; // × (1 − percaya diri) × (1 − ketenangan)
const PANIC_MAX_CHANCE = 0.8;
const CLEAR_MIN_ANGLE = (15 * Math.PI) / 180; // dari arah lurus ke depan, menuju garis samping terdekat
const CLEAR_MAX_ANGLE = (70 * Math.PI) / 180;
const CLEAR_MIN_SPEED = 20; // m/s
const CLEAR_MAX_SPEED = 26;

export function canPanicClear(holder, ball, match) {
  if (!PANIC_ROLES.includes(holder.role)) return false;
  if (holder.condition.blunders < PANIC_MIN_BLUNDERS) return false;
  if (ball.heldTicks !== PANIC_DECISION_TICK) return false;
  if (forwardOf(ball, holder.attacksRight) >= PITCH.length / 2) return false;
  const opponentTeamId = match.teamIds.find((id) => id !== holder.teamId);
  return match.goals[holder.teamId] < match.goals[opponentTeamId];
}

// ---- Sapuan aman (29 Okt, "bola lebih sering keluar") ------------------------
// Bek/gelandang yang ditekan di sepertiga lapangan sendiri tanpa opsi operan aman membuang
// bola ke arah garis samping (lebih baik lemparan lawan daripada kehilangan bola di depan gawang).
// Dulu ia dipaksa mengoper berisiko → bola hampir tidak pernah keluar (lemparan ~2,7 per laga, nyata ~40).
export const SAFETY_CLEAR = Object.freeze({
  ownThird: 40, // meter dari garis gawang sendiri
  chance: Object.freeze({ low: 0.6, high: 0.95 }), // menurut Keputusan
});

export function canSafetyClear(holder, ball, pressured, bestSafe) {
  if (holder.role === 'GK' || !pressured || bestSafe) return false;
  return forwardOf(ball, holder.attacksRight) <= SAFETY_CLEAR.ownThird;
}

function safetyClearChance(holder) {
  const t = (holder.skills.keputusan - 1) / 19;
  return SAFETY_CLEAR.chance.low + (SAFETY_CLEAR.chance.high - SAFETY_CLEAR.chance.low) * t;
}

function panicChance(holder) {
  const composure = (holder.skills.ketenangan - 1) / 19;
  const raw = PANIC_BASE_CHANCE + PANIC_EXTRA_CHANCE * (1 - holder.condition.confidence) * (1 - composure);
  return Math.min(PANIC_MAX_CHANCE, raw);
}

function clearVelocity(holder, ball, rng, scale) {
  const forward = holder.attacksRight ? 0 : Math.PI;
  // Ke arah garis samping terdekat (dari sudut pandang arah serang).
  const towardTop = ball.y < PITCH.width / 2;
  const sideSign = (towardTop ? -1 : 1) * (holder.attacksRight ? 1 : -1);
  const angle =
    forward +
    sideSign * rng.range(CLEAR_MIN_ANGLE, CLEAR_MAX_ANGLE) +
    rng.normal(0, blunder(holder, 'passAngle') * scale);
  const speed = Math.min(MAX_KICK_SPEED, rng.range(CLEAR_MIN_SPEED, CLEAR_MAX_SPEED));
  if (forwardOf(ball, holder.attacksRight) <= PITCH.penaltyAreaDepth && rng.chance(0.4)) {
    return wideDeflection(ball, holder.attacksRight, speed * 0.65, rng);
  }
  return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
}

// ---- Umpan silang & sepak pojok (percobaan 2, 28 Okt) -----------------------
// Pemegang bola di sayap dekat garis gawang lawan, dengan rekan di kotak penalti,
// bisa melambungkan bola ke kepala rekan itu. Sepak pojok selalu dilambungkan
// kalau ada rekan di kotak.
const CROSS_ZONE_DEPTH = 35; // m dari garis gawang lawan (2 Nov: 30 → 35, umpan silang awal; umpan silang dulu ±9 per tim, nyata ±15–20)
const CROSS_ZONE_MIN_WIDE = 8; // m dari garis tengah memanjang (2 Nov: 10 → 8)
const CORNER_RADIUS = 3; // m dari titik pojok
const CORNER_HOLD_TICKS = 5; // persiapan pojok terjadi di jeda bola keluar
const BALL_PICKUP_RADIUS = 5; // meter: pemain sedekat ini memungut sendiri bola yang keluar
const CORNER_WINDOW_TICKS = 65; // 6,5 detik sejak eksekusi, berakhir lebih dini jika lawan menguasai bola/bola mati
const CROSS_AIM_MIN_DEPTH = 4; // m dari garis gawang
const CROSS_AIM_MAX_DEPTH = 15;
const LOW_CROSS = Object.freeze({ depth: 20, minDistance: 7, maxDistance: 28, arrival: 8.5, chance: 0.65 });
const CROSS_AIM_TOWARD_GOAL = 1.5; // m: bidik sedikit di depan sasaran, ke arah gawang
// Penyerang yang menyerbu kotak saat umpan silang akan / sedang datang.
const BOX_RUN_ROLES = Object.freeze(['ST', 'LW', 'RW', 'LM', 'RM', 'AM', 'CM']);
const BOX_RUN_COUNT = 3;
// Striker menempel di bahu bek terakhir hanya saat bola sedekat ini ke garis gawang lawan.
const SHOULDER_BALL_RANGE = 40; // meter

function opponentGoalPoint(attacksRight) {
  return { x: attacksRight ? PITCH.length : 0, y: PITCH.width / 2 };
}

function depthToGoalLine(point, attacksRight) {
  return attacksRight ? PITCH.length - point.x : point.x;
}

export function inCrossZone(ball, attacksRight) {
  return (
    depthToGoalLine(ball, attacksRight) <= CROSS_ZONE_DEPTH && Math.abs(ball.y - PITCH.width / 2) >= CROSS_ZONE_MIN_WIDE
  );
}

export function shouldLowCross(ball, aim, holder, rng) {
  const d = distance(ball, aim);
  return depthToGoalLine(ball, holder.attacksRight) <= LOW_CROSS.depth &&
    d >= LOW_CROSS.minDistance && d <= LOW_CROSS.maxDistance &&
    rng.chance(LOW_CROSS.chance);
}

function atCornerSpot(ball, attacksRight) {
  const goalLineX = attacksRight ? PITCH.length : 0;
  return Math.min(Math.hypot(ball.x - goalLineX, ball.y), Math.hypot(ball.x - goalLineX, ball.y - PITCH.width)) <= CORNER_RADIUS;
}

function inOpponentBox(point, attacksRight) {
  return insideOwnPenaltyArea(point, !attacksRight);
}

// Sasaran umpan silang terbaik: rekan di kotak lawan, tidak offside,
// dengan keunggulan udara terbesar atas bek terdekatnya. null kalau tidak ada.
// prefer (opsional): titik tujuan skema pojok — sasaran dekat titik itu lebih disukai.
function pickCrossTarget(holder, ball, players, prefer = null) {
  const opponents = players.filter((p) => p.teamId !== holder.teamId);
  const line = offsideLine(opponents, holder.attacksRight);
  const goal = opponentGoalPoint(holder.attacksRight);
  let best = null;
  for (const mate of players) {
    if (mate.teamId !== holder.teamId || mate.id === holder.id || mate.role === 'GK') continue;
    if (!inOpponentBox(mate, holder.attacksRight)) continue;
    if (isOffside(mate, ball, line, holder.attacksRight)) continue;
    let marker = null;
    for (const o of opponents) {
      if (o.role === 'GK') continue;
      if (!marker || distance(o, mate) < distance(marker, mate)) marker = o;
    }
    const gap = marker ? Math.min(4, distance(marker, mate)) : 4;
    const edge =
      (mate.skills.duelUdara - (marker ? marker.skills.duelUdara : 1)) / 19 +
      gap * 0.15 -
      distance(mate, goal) * 0.02 -
      (prefer ? distance(mate, prefer) * 0.08 : 0);
    if (!best || edge > best.edge) best = { mate, edge };
  }
  if (!best) return null;

  // Bidik sedikit di depan sasaran (ke arah gawang), dalam rentang kedalaman yang wajar.
  const toGoal = distance(best.mate, goal);
  const lead = toGoal > 0 ? CROSS_AIM_TOWARD_GOAL / toGoal : 0;
  const raw = { x: best.mate.x + (goal.x - best.mate.x) * lead, y: best.mate.y + (goal.y - best.mate.y) * lead };
  const depth = Math.min(CROSS_AIM_MAX_DEPTH, Math.max(CROSS_AIM_MIN_DEPTH, depthToGoalLine(raw, holder.attacksRight)));
  const aim = { x: holder.attacksRight ? PITCH.length - depth : depth, y: raw.y };
  if (distance(ball, aim) < 6) return null; // terlalu dekat untuk dilambungkan
  return { target: best.mate, aim };
}

// Titik-titik serbuan kotak: tiang dekat, titik penalti, tiang jauh (dilihat dari sisi bola).
// Skema pojok (29 Okt) mengubah ke mana penyerang menyerbu:
//   tiangDekat: dua ke tiang dekat; tiangJauh: dua ke tiang jauh; pendek: satu rekan mendekat ke bola.
export function boxRunSpots(ball, attacksRight, scheme = 'campur') {
  const mid = PITCH.width / 2;
  const side = ball.y < mid ? -1 : 1;
  const at = (depth, y) => ({ x: attacksRight ? PITCH.length - depth : depth, y });
  const near = at(6, mid + side * 3);
  const penaltySpot = at(11, mid);
  const far = at(6.5, mid - side * 3.5);
  if (scheme === 'tiangDekat') return [near, at(8.5, mid + side * 1), penaltySpot];
  if (scheme === 'tiangJauh') return [far, at(9, mid - side * 1.5), penaltySpot];
  if (scheme === 'pendek') {
    // Rekan datang ke tepi kotak di sisi bola, ~9 m dari pojok: opsi operan pendek.
    const short = clampToPitch({ x: attacksRight ? PITCH.length - 3 : 3, y: ball.y - side * 9 }, 1);
    return [short, penaltySpot, near];
  }
  return [near, penaltySpot, far];
}

// Titik bidik pilihan skema pojok (tiang dekat / jauh), atau null.
function cornerPreferredSpot(ball, attacksRight, scheme) {
  if (scheme !== 'tiangDekat' && scheme !== 'tiangJauh') return null;
  const spots = boxRunSpots(ball, attacksRight, scheme);
  return spots[0];
}

// Penyerang mana menuju titik serbuan mana. Map playerId → titik.
// Pertahanan kotak (2 Nov, ronde realisme): saat lawan siap mengumpan silang / sepak pojok / bola silang
// di udara, bek & satu gelandang bertahan turun mengisi titik kunci di kotak. Dulu hanya ±3 bek di kotak
// saat umpan silang dilepas (nyata 5–7) → gol per umpan silang ±2× dunia nyata, pojok 13% (nyata ±3%).
// Titik: kedalaman dari garis gawang sendiri (m) & geser ke sisi bola (+ = sisi bola).
export const BOX_DEFENSE = Object.freeze({
  spots: Object.freeze([
    Object.freeze({ depth: 5.5, side: 3.5 }), // tiang dekat
    Object.freeze({ depth: 7.5, side: 0 }), // tengah
    Object.freeze({ depth: 6.5, side: -4.5 }), // tiang jauh
    Object.freeze({ depth: 11, side: 1.5 }), // titik penalti
    Object.freeze({ depth: 15, side: -2 }), // tepi kotak (bola tarik-balik)
  ]),
  roles: Object.freeze(['CB', 'LB', 'RB', 'DM']),
});

export function boxDefenseTargets(players, defendingTeamId, ball, defendersAttackRight, excluded = new Set()) {
  const pool = players.filter((p) => p.teamId === defendingTeamId && BOX_DEFENSE.roles.includes(p.role) && !excluded.has(p.id));
  const result = new Map();
  if (pool.length === 0) return result;
  const goalX = defendersAttackRight ? 0 : PITCH.length;
  const into = defendersAttackRight ? 1 : -1;
  const ballSide = Math.sign(ball.y - PITCH.width / 2) || 1;
  const spots = BOX_DEFENSE.spots.slice(0, pool.length).map((s) => ({ x: goalX + into * s.depth, y: PITCH.width / 2 + ballSide * s.side }));
  const chosen = [...pool].sort((a, b) => distance(a, spots[1]) - distance(b, spots[1]) || a.id.localeCompare(b.id)).slice(0, spots.length);
  const cost = chosen.map((p) => spots.map((sp) => distance(p, sp) ** 2));
  const assign = minCostAssignment(cost);
  chosen.forEach((p, i) => result.set(p.id, spots[assign[i]]));
  return result;
}

function assignBoxRuns(players, teamId, ball, attacksRight, excluded, scheme = 'campur') {
  const runs = new Map();
  const free = players.filter(
    (p) => p.teamId === teamId && BOX_RUN_ROLES.includes(p.role) && !excluded.has(p.id),
  );
  for (const spot of boxRunSpots(ball, attacksRight, scheme).slice(0, BOX_RUN_COUNT)) {
    let best = null;
    for (const p of free) {
      if (runs.has(p.id)) continue;
      if (!best || distance(p, spot) < distance(best, spot)) best = p;
    }
    if (best) runs.set(best.id, spot);
  }
  return runs;
}

// Keputusan pemegang bola:
//   { type: 'clear' } | { type: 'shoot', shot } | { type: 'cross', aim } | { type: 'pass', option }
//   | null (terus menggiring)
// Lemparan ke dalam. Jangkauan dari stat Kekuatan: 14 m (lemah) – 28 m (pelempar jauh). Laju
// maksimal lemparan jauh di bawah tendangan (±16 m/s vs 26 m/s), jadi bola lebih mudah dijangkau lawan.
export const THROW_IN = Object.freeze({ minRange: 14, maxRange: 28, maxSpeed: 16, minDistance: 4 });

export function throwRange(holder) {
  const k = holder.stats?.kekuatan;
  const t = Number.isFinite(k) ? Math.min(1, Math.max(0, (k - 1) / 19)) : 0.5;
  return THROW_IN.minRange + t * (THROW_IN.maxRange - THROW_IN.minRange);
}

function throwInDecision(holder, ball, players, opponents, rng, context) {
  const range = throwRange(holder);
  const mates = players.filter((p) => p.teamId === holder.teamId);
  const capped = (o) => {
    const d = distance(ball, o.target);
    return { ...o, speed: Math.min(THROW_IN.maxSpeed, passSpeedForDistance(d)) };
  };
  const options = evaluatePassOptions({ holder, origin: ball, teammates: mates, opponents, attacksRight: holder.attacksRight, previousOwnerId: null, rng, directness: 1 })
    .filter((o) => !o.through && distance(ball, o.target) <= range)
    .map(capped);
  const pick = options.find((o) => o.safe) ?? options[0];
  if (pick) return { type: 'pass', option: pick, context, throwIn: true };
  // Tidak ada pilihan biasa: lempar ke rekan terdekat (dibatasi jangkauan), apa pun risikonya.
  const near = mates
    .filter((p) => p.id !== holder.id && p.role !== 'GK' && distance(ball, p) >= THROW_IN.minDistance)
    .sort((a, b) => distance(ball, a) - distance(ball, b) || a.id.localeCompare(b.id))[0];
  if (!near) return null;
  const d = distance(ball, near);
  const k = Math.min(1, range / d);
  const target = clampToPitch({ x: ball.x + (near.x - ball.x) * k, y: ball.y + (near.y - ball.y) * k }, 0.5);
  const td = distance(ball, target);
  if (!(td > 0)) return null;
  return {
    type: 'pass',
    option: { receiver: near, target, speed: Math.min(THROW_IN.maxSpeed, passSpeedForDistance(td)), margin: 0, trueMargin: 0, score: 0, safe: false, offside: false, through: false },
    context,
    throwIn: true,
  };
}

function decideHolder(holder, ball, players, rng, match) {
  const opponents = players.filter((p) => p.teamId !== holder.teamId);
  const context = conditionContext(holder, players, match);
  const { pressured } = context;

  // Bola mati dicek PALING AWAL: eksekutor tidak boleh memakai keputusan biasa (tembak/oper)
  // sebelum aturan bola matinya selesai (bug 29 Okt: penalti & tendangan bebas ditembak seperti biasa).
  // Penalti: langsung ditendang.
  if (ball.setPieceKind === 'penalty') return { type: 'penalty', context };

  if (ball.setPieceKind === 'corner') {
    if (ball.heldTicks < CORNER_HOLD_TICKS) return null;
    const scheme = match.setPieces?.[holder.teamId]?.corner ?? 'campur';
    if (scheme !== 'pendek') {
      const aim = cornerPreferredSpot(ball, holder.attacksRight, scheme);
      const target = pickCrossTarget(holder, ball, players, aim);
      return { type: 'cross', aim: target?.aim ?? aim ?? boxRunSpots(ball, holder.attacksRight)[1], context };
    }
    const options = evaluatePassOptions({ holder, origin: ball, teammates: players.filter(p => p.teamId === holder.teamId),
      opponents, attacksRight: holder.attacksRight, previousOwnerId: null, rng, directness: 1 }).filter(o=>!o.through);
    const short = options.filter(o=>distance(ball,o.target)<=15);
    const pick = short.find(o=>o.safe) ?? short[0] ?? options[0];
    if (pick) return { type: 'pass', option: pick, context };
    return { type: 'cross', aim: boxRunSpots(ball, holder.attacksRight)[1], context };
  }

  // Tendangan bebas: tunggu pagar betis & posisi siap, lalu tembak langsung bila cukup dekat.
  if (ball.setPieceKind === 'freeKick') {
    if (ball.heldTicks < FREE_KICK.holdTicks) return null;
    if (ball.heldTicks === FREE_KICK.holdTicks) {
      // Skema tendangan bebas pilihan pelatih (tactics.js).
      const scheme = match.setPieces?.[holder.teamId]?.freeKick ?? 'otomatis';
      const goal = opponentGoalPoint(holder.attacksRight);
      const near = distance(ball, goal) <= FREE_KICK.shotRange && goalAngle(ball, holder.attacksRight) >= FREE_KICK.minShotAngle;
      const shootChance = scheme === 'tembak' ? 1 : scheme === 'otomatis' ? FREE_KICK.shotChance : 0;
      if (near && rng.chance(shootChance)) return { type: 'freeKickShot', context };
      // Tidak ditembak: lambungkan ke kotak bila cukup dekat & ada sasaran (skema "pendek": dimainkan biasa).
      if (scheme !== 'pendek' && distance(ball, goal) <= FREE_KICK.crossRange) {
        const target = pickCrossTarget(holder, ball, players);
        if (target) return { type: 'cross', aim: target.aim, context, freeKick: true };
      }
    }
    const options = evaluatePassOptions({ holder, origin: ball, teammates: players.filter(p => p.teamId === holder.teamId),
      opponents, attacksRight: holder.attacksRight, previousOwnerId: null, rng, directness: 1 }).filter(o => !o.through);
    const pick = options.find(o => o.safe) ?? options[0];
    if (pick) return { type: 'pass', option: pick, context };
    // No available ground target: legally deliver into space toward a teammate.
    const mate = players.filter(p => p.teamId === holder.teamId && p.id !== holder.id)
      .sort((a,b) => distance(a, ball) - distance(b,ball) || a.id.localeCompare(b.id))[0];
    if (mate && distance(mate, ball) > 1) return { type: 'pass', option: {receiver: mate, target: {x:mate.x,y:mate.y}, speed: passSpeedForDistance(distance(mate,ball)), safe:false, through:false}, context };
    return null;
  }

  // Lemparan ke dalam (10 Nov, masukan pengguna: pelempar sempat "menendang" bola jauh ke kotak):
  // hanya operan tangan ke rekan dalam jangkauan lemparan, laju lemparan terbatas. Tidak ada tembakan,
  // umpan silang, lambungan, bola panjang, giring, atau perintah skema.
  if (ball.setPieceKind === 'throwIn') return throwInDecision(holder, ball, players, opponents, rng, context);

  // Strategi detil: perintah skrip untuk pemegang bola ini (keputusan dipaksa, hasil tetap fisika).
  const order = match.scriptOrders?.[holder.teamId];
  if (order && ball.setPieceKind === null) {
    if (ball.heldTicks < SCRIPT.minHeldTicks) return null;
    if (order.type === 'oper') {
      const options = evaluatePassOptions({
        holder,
        origin: ball,
        teammates: players.filter((p) => p.teamId === holder.teamId),
        opponents,
        attacksRight: holder.attacksRight,
        previousOwnerId: null,
        directness: 1,
      });
      let opt = options.find((o) => o.receiver.id === order.to);
      // Penerima di luar jarak pandang / pilihan biasa (2 Nov, keputusan pengguna): operan skema tetap
      // dilakukan — sampai atau tidaknya urusan stat & fisika (makin jauh, makin mudah dipotong / meleset).
      if (!opt) {
        const receiver = players.find((p) => p.id === order.to && p.teamId === holder.teamId);
        const d = receiver ? distance(ball, receiver) : 0;
        if (!receiver || d < 1) return { type: 'scriptAbort', context };
        const speed = passSpeedForDistance(d, blunder(holder, 'passArrival'));
        const lead = (d / speed) * 0.6;
        const target = clampToPitch({ x: receiver.x + receiver.vx * lead, y: receiver.y + receiver.vy * lead }, 0.5);
        opt = { receiver, target, speed: passSpeedForDistance(distance(ball, target), blunder(holder, 'passArrival')), margin: 0, trueMargin: 0, score: 0, safe: false, offside: false, through: false };
      }
      return { type: 'pass', option: opt, context, script: 'oper' };
    }
    if (order.type === 'tembak') {
      const shot = evaluateShot({ origin: ball, opponents, attacksRight: holder.attacksRight, pressured, shotSpeed: shotSpeedFor(holder), screeners: players.filter((p) => p.id !== holder.id) });
      return shot ? { type: 'shoot', shot, context, script: 'tembak' } : { type: 'scriptAbort', context };
    }
    if (order.type === 'umpanSilang') return { type: 'scriptCross', aim: order.pitchPoint, context, script: 'umpanSilang' };
    if (order.type === 'giring') return distance(holder, order.pitchPoint) <= SCRIPT.arriveRadius ? { type: 'scriptDone', context, script: 'giring' } : null;
  }

  if (canPanicClear(holder, ball, match) && rng.chance(panicChance(holder))) return { type: 'clear', context };

  // Lolos satu lawan satu: tidak mengoper, lari ke gawang dan tembak saat cukup dekat.
  const breakaway = isBreakaway(holder, opponents, holder.attacksRight);

  if (ball.heldTicks >= SHOT_MIN_TICKS) {
    // Insting gol: makin dekat gawang lawan, makin besar dorongan menembak.
    const toGoal = distance(ball, opponentGoalPoint(holder.attacksRight));
    const shot = evaluateShot({
      origin: ball,
      opponents,
      attacksRight: holder.attacksRight,
      pressured,
      thresholdScale: shotThresholdScale(holder) * instinctShotScale(holder, toGoal) * (context.homeVenue ? 0.95 : 1),
      shotSpeed: shotSpeedFor(holder),
      screeners: players.filter((p) => p.id !== holder.id),
    });
    if (shot?.shouldShoot) return { type: 'shoot', shot, context };
    if (breakaway && shot && shot.quality > 0 && shot.distance <= BREAKAWAY_SHOOT_DISTANCE) {
      return { type: 'shoot', shot, context };
    }
  }
  if (breakaway) return null;

  // Umpan silang dalam permainan terbuka. Pojok diproses sebelum keputusan umum.
  const cross =
    holder.role !== 'GK' && inCrossZone(ball, holder.attacksRight)
      ? pickCrossTarget(holder, ball, players)
      : null;

  // Rekan mulai berlari ke belakang garis bek: lihat dan layani larinya sekarang.
  const runnerAvailable = players.some((p) => p.teamId === holder.teamId && p.task === 'run');
  const ready =
    ball.heldTicks >= ball.holdTarget ||
    (pressured && ball.heldTicks >= PRESSURED_MIN_TICKS) ||
    (runnerAvailable && ball.heldTicks >= RUN_SPOT_MIN_TICKS);
  if (!ready) return null;

  // Kelompok aktif untuk pemegang bola ini (bobot operan ke rekan sekelompok).
  const group = match.groupOf?.[holder.teamId] ?? null;
  // Kecenderungan umpan silang dari filosofi pelatih.
  const crossChance = Math.min(MAX_CROSS_CHANCE, match.philosophies[holder.teamId].crossPreference * (match.crossScale?.[holder.teamId] ?? 1));
  if (cross && rng.chance(Math.min(MAX_CROSS_CHANCE, crossChance * (depthToGoalLine(ball, holder.attacksRight) <= 20 ? 1.25 : 1)))) {
    return { type: 'cross', aim: cross.aim, context };
  }

  const options = evaluatePassOptions({
    holder,
    origin: ball,
    teammates: players.filter((p) => p.teamId === holder.teamId),
    opponents,
    attacksRight: holder.attacksRight,
    previousOwnerId: ball.previousOwnerId,
    rng,
    misjudgeScale: blunderScale(holder, context),
    progressScale: progressWeightScale(holder),
    directness: match.styles?.[holder.teamId]?.directness ?? 1,
    bonusFor: group ? (rid) => groupPassBonus(group, holder.id, rid, ball.previousOwnerId) : null,
  });
  const preferred = options[0] ?? null;
  // Jangan otomatis mengoper berisiko di sepertiga sendiri saat ada jalur aman.
  // Di tengah/akhir lapangan dan gaya langsung, pilihan progresif tetap diprioritaskan.
  const ownThird = forwardOf(ball, holder.attacksRight) <= PITCH.length / 3;
  const direct = match.styles?.[holder.teamId]?.longBalls;
  const safeExit = ownThird && !direct && preferred && !preferred.safe
    ? options.find(o => o.safe && forwardOf(o.target, holder.attacksRight) >= forwardOf(ball, holder.attacksRight) - 8)
    : null;
  const best = safeExit ?? preferred;
  if (forwardOf(ball, holder.attacksRight) <= PITCH.penaltyAreaDepth && canSafetyClear(holder, ball, pressured, options.some(o=>o.safe)) &&
      rng.chance(safetyClearChance(holder))) return { type: 'safetyClear', context, pressured };
  // Bola lambung ke belakang garis (31 Okt): untuk pelari yang sedang berlari, bila terobosan tanah
  // tidak aman dan ruang di belakang garis lapang (hukuman garis bek tinggi).
  if (runnerAvailable && holder.role !== 'GK' && !(best?.through && best.safe)) {
    const runner = players.find((p) => p.teamId === holder.teamId && p.task === 'run');
    const line = offsideLine(opponents, holder.attacksRight);
    const defenderTime = (point) => Math.min(...opponents.map((o) => reachTime(o, point)));
    const lob = runner ? overTopPoint(ball, runner, line, holder.attacksRight, defenderTime) : null;
    if (lob && rng.chance(OVER_TOP_CHANCE)) return { type: 'overTop', aim: lob.point, runnerId: runner.id, context };
  }
  // Umpan pindah sisi (2 Nov): bola di satu sisi, rekan bebas di sisi jauh → lambung diagonal.
  // Peluang naik dengan stat Visi; lebih sering bila operan terbaik tidak maju atau sedang ditekan.
  if (holder.role !== 'GK' && !(best?.through && best.safe)) {
    const sw = switchTarget(holder, players.filter((p) => p.teamId === holder.teamId), opponents, holder.attacksRight);
    if (sw) {
      const visi = (holder.skills.visi - 1) / 19;
      const stuck = !best || !best.safe || pressured || forwardOf(best.target, holder.attacksRight) - forwardOf(ball, holder.attacksRight) < SWITCH.stuckProgress;
      const chance = (SWITCH.chance.low + (SWITCH.chance.high - SWITCH.chance.low) * visi) * (stuck ? SWITCH.stuckBoost : 1);
      if (rng.chance(Math.min(0.95, chance))) return { type: 'switch', aim: sw.aim, receiverId: sw.receiverId, context };
    }
  }
  // Tidak ada operan aman: umpan silang jadi jalan keluar sebelum dipaksa mengoper.
  if (cross && !best?.safe) return { type: 'cross', aim: cross.aim, context };
  if (!best) return null;

  const forced =
    ball.heldTicks >= FORCED_PASS_TICKS || (pressured && ball.heldTicks >= PRESSURED_FORCED_TICKS);
  // Gaya operan "langsung" (7 Nov, diagnosis blok rendah: 25–33% bola hilang di sepertiga sendiri saat
  // dipress): dipaksa di sepertiga sendiri tanpa operan aman → tendang panjang ke penyerang terdepan
  // (duel udara), seperti tim blok rendah sungguhan. Hanya untuk tim yang memilihnya.
  if (forced && !best.safe && match.styles?.[holder.teamId]?.longBalls && forwardOf(ball, holder.attacksRight) <= LONG_BALL.ownThird && rng.chance(LONG_BALL.chance)) {
    const long = longBallTarget(holder, players.filter((p) => p.teamId === holder.teamId), offsideLine(opponents, holder.attacksRight), holder.attacksRight);
    if (long) return { type: 'longBall', aim: long.aim, context };
  }
  // Dipaksa melepas bola di dekat gawang sendiri tanpa opsi aman: buang ke samping.
  if (forced && canSafetyClear(holder, ball, pressured, best.safe) && rng.chance(safetyClearChance(holder))) {
    return { type: 'safetyClear', context, pressured };
  }
  return best.safe || forced ? { type: 'pass', option: best, context } : null;
}

// Bola meninggalkan kaki pemain (operan, tembakan, atau terlepas karena tekel).
function releaseBall(ball, kicker, velocity, extra) {
  return {
    ...ball,
    vx: velocity.vx,
    vy: velocity.vy,
    ownerId: null,
    heldTicks: 0,
    holdTarget: 0,
    previousOwnerId: kicker.id,
    kickerId: kicker.id,
    kickCooldown: KICK_COOLDOWN_TICKS,
    passTargetId: null,
    passTeamId: null,
    shotTeamId: null,
    offsideFlagIds: [],
    offsideTrueIds: [],
    offsideTeamId: null,
    lastTouchTeamId: kicker.teamId,
    restartTeamId: null,
    restartKind: null,
    setPieceKind: null,
    z: 0,
    vz: 0,
    crossTeamId: null,
    overTop: false,
    switchPlay: false,
    longBall: false,
    shotKind: null,
    fromCorner: false,
    outFrom: null,
    ...extra,
  };
}

// Arah dan laju operan setelah diberi meleset sesuai stat Passing pengoper,
// diperbesar oleh kondisi (scale ≥ 1: lelah, tekanan, percaya diri, form).
function passVelocity(ball, option, passer, rng, scale = 1) {
  const d = distance(ball, option.target);
  if (!(d > 0)) throw new Error('passVelocity: jarak operan nol');
  const angle =
    Math.atan2(option.target.y - ball.y, option.target.x - ball.x) + rng.normal(0, blunder(passer, 'passAngle') * scale);
  const speedFactor = Math.max(0.5, 1 + rng.normal(0, blunder(passer, 'passSpeed') * scale));
  const speed = Math.min(MAX_KICK_SPEED, option.speed * speedFactor);
  return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
}

// Sentuhan pertama terlalu jauh (stat Kontrol): bola memantul dari kaki,
// makin sering untuk bola yang datang kencang. Kiper yang memakai tangan
// di kotaknya tidak terkena aturan ini (lihat keeper.js).
const HEAVY_TOUCH_MAX_CHANCE = 0.6;
const HEAVY_TOUCH_SPEED_MIN = 0.3; // bagian dari laju datang
const HEAVY_TOUCH_SPEED_MAX = 0.55;
const HEAVY_TOUCH_SPREAD = (40 * Math.PI) / 180;

// Tembakan yang mengenai bek lapangan biasanya memantul liar, tidak langsung dikuasai.
const BLOCK_DEFLECT_CHANCE = 0.75;
const DEFLECT_SPEED_MIN = 0.25; // bagian dari laju datang
const DEFLECT_SPEED_MAX = 0.55;
const DEFLECT_SPREAD = (60 * Math.PI) / 180;

// Blokan membelok (29 Okt): sebagian blokan tidak memantul balik, tetapi membelok ke samping
// dan terus ke arah gawang → sering keluar lewat garis gawang → sepak pojok.
const DEFLECT_ON_CHANCE = 0.5;

function deflectVelocity(ball, rng, contact, blocker) {
  const speed = Math.hypot(ball.vx, ball.vy);
  // Blok dekat garis gawang dapat tetap membawa momentum bola ke luar samping gawang.
  // Bukan sepak pojok otomatis: lintasan masih diperiksa dan dapat dipotong pemain.
  if (forwardOf(contact, blocker.attacksRight) <= 16 && rng.chance(0.82)) {
    return wideDeflection(contact, blocker.attacksRight, speed * rng.range(0.65, 0.85), rng);
  }
  if (rng.chance(DEFLECT_ON_CHANCE)) {
    const turn = (rng.chance(0.5) ? 1 : -1) * rng.range(0.5, 1.2);
    const angle = Math.atan2(ball.vy, ball.vx) + turn;
    const out = speed * rng.range(DEFLECT_SPEED_MIN, DEFLECT_SPEED_MAX);
    return { vx: Math.cos(angle) * out, vy: Math.sin(angle) * out };
  }
  const angle = Math.atan2(ball.vy, ball.vx) + Math.PI + rng.range(-DEFLECT_SPREAD, DEFLECT_SPREAD);
  const out = speed * rng.range(DEFLECT_SPEED_MIN, DEFLECT_SPEED_MAX);
  return { vx: Math.cos(angle) * out, vy: Math.sin(angle) * out };
}

function reactionTicks(player) {
  return Math.round(player.profile.reaction * TICK_RATE);
}

function heavyTouchChance(player, incomingSpeed, scale = 1) {
  return Math.min(HEAVY_TOUCH_MAX_CHANCE, (incomingSpeed / 10) * blunder(player, 'heavyTouchPer10ms') * scale);
}

function heavyTouchVelocity(ball, rng) {
  const speed = Math.hypot(ball.vx, ball.vy);
  const angle = Math.atan2(ball.vy, ball.vx) + rng.range(-HEAVY_TOUCH_SPREAD, HEAVY_TOUCH_SPREAD);
  const out = speed * rng.range(HEAVY_TOUCH_SPEED_MIN, HEAVY_TOUCH_SPEED_MAX);
  return { vx: Math.cos(angle) * out, vy: Math.sin(angle) * out };
}

// Apakah arah bola saat ini akan melewati garis gawang di antara tiang?
function headingBetweenPosts(ball) {
  if (ball.vx === 0) return false;
  const lineX = ball.vx > 0 ? PITCH.length : 0;
  const y = ball.y + ball.vy * ((lineX - ball.x) / ball.vx);
  return isBetweenPosts(y);
}

// Tembakan lawan yang sampai ke jangkauan kiper di kotaknya sendiri.
function isShotReachingKeeper(ball, player, point) {
  return (
    player.role === 'GK' &&
    ball.shotTeamId !== null &&
    ball.shotTeamId !== player.teamId &&
    isKeeperHandling(player, point)
  );
}

// tempo: pengali lama menahan bola dari filosofi pelatih (philosophy.js).
function gainControl(ball, controller, stats, rng, note, tempo = 1) {
  if (typeof note !== 'function') throw new TypeError('gainControl: note wajib berupa fungsi');
  if (!(tempo > 0)) throw new RangeError(`gainControl: tempo tidak valid ${tempo}`);
  if (ball.passTeamId !== null && controller.teamId === ball.passTeamId && controller.id !== ball.kickerId) {
    stats.passes[controller.teamId].completed += 1;
    if (ball.kickerId) note(ball.kickerId, 'passCompleted');
  } else if (ball.passTeamId !== null && ball.kickerId) {
    note(ball.kickerId, 'passIntercepted');
  }
  const isRestart = ball.restartTeamId !== null;
  if (!isRestart && ball.lastTouchTeamId !== null && controller.teamId !== ball.lastTouchTeamId) {
    stats.turnovers += 1;
  }

  const isKeeper = controller.role === 'GK';
  const placedFreeKick = isRestart && ball.restartKind === 'freeKick';
  return {
    ...ball,
    ...(placedFreeKick ? { x: ball.x, y: ball.y } : ballAtFeet(controller)),
    vx: placedFreeKick ? 0 : controller.vx,
    vy: placedFreeKick ? 0 : controller.vy,
    ownerId: controller.id,
    heldTicks: 0,
    holdTarget: isKeeper
      ? rng.int(KEEPER_HOLD_MIN_TICKS, KEEPER_HOLD_MAX_TICKS)
      : Math.max(
          MIN_HOLD_TICKS,
          Math.round(rng.int(HOLD_MIN_TICKS, HOLD_MAX_TICKS) * tempo * blunder(controller, 'holdTempo')),
        ),
    previousOwnerId: ball.kickerId ?? ball.previousOwnerId,
    kickerId: null,
    kickCooldown: 0,
    passTargetId: null,
    passTeamId: null,
    shotTeamId: null,
    offsideFlagIds: [],
    offsideTrueIds: [],
    offsideTeamId: null,
    lastTouchTeamId: controller.teamId,
    restartTeamId: null,
    restartKind: null,
    // Pemegang bola yang mengeksekusi bola mati (pojok, lemparan, tendangan gawang
    // dibebaskan dari offside saat bola itu dimainkan).
    setPieceKind: isRestart ? ball.restartKind : null,
    z: 0,
    vz: 0,
    crossTeamId: null,
    overTop: false,
    switchPlay: false,
    longBall: false,
    shotKind: null,
  };
}

// Di mana lintasan from→to memotong garis gawang, kalau memotong.
// Mengembalikan { lineX, y, u } (u = posisi relatif di lintasan) atau null.
export function goalLineCrossing(from, to) {
  for (const lineX of [0, PITCH.length]) {
    // Bola harus melewati garis sepenuhnya; berada tepat di garis belum dihitung.
    const crosses = lineX === 0 ? from.x >= 0 && to.x < 0 : from.x <= lineX && to.x > lineX;
    if (!crosses) continue;
    const u = (lineX - from.x) / (to.x - from.x);
    return { lineX, y: from.y + (to.y - from.y) * u, u };
  }
  return null;
}

export function firstBoundaryCrossing(from, to) {
  const goal = goalLineCrossing(from, to);
  let first = goal ? { ...goal, x: goal.lineX, kind: 'endline' } : null;
  for (const lineY of [0, PITCH.width]) {
    const crosses = lineY === 0 ? from.y >= 0 && to.y < 0 : from.y <= lineY && to.y > lineY;
    if (!crosses) continue;
    const u = (lineY - from.y) / (to.y - from.y);
    if (!first || u < first.u) first = { kind: 'touchline', lineY, x: from.x + (to.x - from.x) * u, y: lineY, u };
  }
  return first;
}

// Bola keluar: diberikan ke lawan dari tim yang terakhir menyentuh.
//   lewat garis samping              → lemparan ke dalam (versi sederhana) di titik keluar
//   lewat garis gawang, milik bertahan → tendangan gawang dari tepi kotak gawang
//   lewat garis gawang, milik penyerang → sepak pojok
function restartFromOut(ball, from, outPoint, teams, teamIds) {
  const restartTeamId = teamIds.find((id) => id !== ball.lastTouchTeamId) ?? teamIds[0];
  const boundary = firstBoundaryCrossing(from, outPoint);
  const crossing = boundary?.kind === 'endline' ? boundary : null;
  const mid = PITCH.width / 2;
  let spot;
  let restartKind = 'throwIn';

  if (crossing) {
    const defendingTeamId = teamIds.find((id) => teams[id].attacksRight === (crossing.lineX === 0));
    restartKind = restartTeamId === defendingTeamId ? 'goalKick' : 'corner';
    if (restartTeamId === defendingTeamId) {
      const halfGoalArea = PITCH.goalAreaWidth / 2;
      spot = {
        x: crossing.lineX === 0 ? PITCH.goalAreaDepth : PITCH.length - PITCH.goalAreaDepth,
        y: Math.min(mid + halfGoalArea, Math.max(mid - halfGoalArea, crossing.y)),
      };
    } else {
      spot = {
        x: crossing.lineX === 0 ? RESTART_INSET : PITCH.length - RESTART_INSET,
        y: crossing.y < mid ? RESTART_INSET : PITCH.width - RESTART_INSET,
      };
    }
  } else {
    spot = clampToPitch(boundary ?? outPoint, RESTART_INSET);
  }

  return {
    ...ball,
    ...spot,
    vx: 0,
    vy: 0,
    ownerId: null,
    heldTicks: 0,
    holdTarget: 0,
    kickerId: null,
    kickCooldown: 0,
    passTargetId: null,
    passTeamId: null,
    shotTeamId: null,
    offsideFlagIds: [],
    offsideTrueIds: [],
    offsideTeamId: null,
    restartTeamId,
    restartKind,
    setPieceKind: null,
    z: 0,
    vz: 0,
    crossTeamId: null,
    overTop: false,
    switchPlay: false,
    longBall: false,
    shotKind: null,
  };
}

// ---- Tendangan bebas (tahap 7b-1) -------------------------------------------
export const FREE_KICK = Object.freeze({
  holdTicks: 10, // persiapan terjadi di jeda setelah peluit; eksekutor masih menunggu 1 detik
  wallRange: 32, // meter ke gawang: dalam jarak ini bertahan memasang pagar betis
  wallSize: 3,
  wallSpacing: 0.8,
  distance: 9.15, // lawan minimal sejauh ini dari bola
  shotRange: 30, // meter ke tengah gawang: boleh ditembak langsung
  crossRange: 42, // meter ke tengah gawang: dilambungkan ke kotak bila tidak ditembak
  minShotAngle: 0.22, // radian sudut gawang yang terlihat
  shotChance: 0.7, // peluang memilih tembakan langsung saat syarat terpenuhi
  shotSpreadScale: 1.4, // lebih sulit dari tembakan biasa
  arrivalHeight: 2.0, // meter: bola melewati pagar dan turun di bawah mistar
});

// ---- Penalti (dimajukan dari 7c, 29 Okt) -------------------------------------
export const PENALTY = Object.freeze({
  takerGap: 0.8, // meter di belakang bola
  outsideDepth: 18.5, // meter dari garis gawang: pemain lain berjejer di tepi luar kotak
  slotSpacing: 2.2,
  staggerDepth: 3,
  arcClearance: 9.65, // meter dari titik penalti
  restDefenders: 2, // bek tim penendang yang berjaga dekat garis tengah
  outlets: 1, // penyerang tim bertahan yang menunggu di depan
  restDistance: 50, // meter dari gawang yang diserang
  outletDistance: 40, // meter dari gawang sendiri (tim bertahan)
  jitter: 2.4, // meter, geseran tetap per pemain
  postInsetMin: 0.45, // bidikan: sekian meter di dalam tiang (di luar jangkauan kiper yang diam)
  postInsetMax: 1.1,
  placementScale: 0.35, // bola diam di titik penalti jauh lebih mudah diarahkan daripada tembakan biasa
  pressureSpread: 0.4, // tambahan meleset × (1 − Ketenangan)
  // Kiper menebak arah: peluang tebakan benar dari Penempatan, laju lompatan dari Refleks.
  // Peluang tebakan benar YANG BERBUAH jangkauan (kiper yang menebak benar pun sering tidak sampai).
  guess: Object.freeze({ low: 0.14, high: 0.26 }),
  commitTicks: 8, // kiper yang sudah melompat tidak bisa berbalik arah selama 0,8 detik
  diveSpeed: Object.freeze({ low: 2.2, high: 3.4 }), // m/s; tebakan benar pun tidak selalu terjangkau
});

export function penaltySpot(kickerAttacksRight) {
  return {
    x: kickerAttacksRight ? PITCH.length - PITCH.penaltySpotDistance : PITCH.penaltySpotDistance,
    y: PITCH.width / 2,
  };
}

export function penaltyBall(ball, kickerTeamId, teams) {
  return {
    ...freeKickBallAt(ball, penaltySpot(teams[kickerTeamId].attacksRight), kickerTeamId, teams),
    restartKind: 'penalty',
  };
}

// Penendang: pemain lapangan dengan Finishing + Ketenangan terbaik.
export function pickPenaltyTaker(players, teamId) {
  const score = (p) => p.skills.finishing + p.skills.ketenangan;
  const candidates = players
    .filter((p) => p.teamId === teamId && p.role !== 'GK')
    .sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  if (candidates.length === 0) throw new Error(`pickPenaltyTaker: tim ${teamId} tanpa pemain lapangan`);
  return candidates[0];
}

// Posisi saat penalti: penendang di belakang bola, kiper bertahan di garis gawang,
// pemain lain di luar kotak & busur, di belakang bola. Map playerId → titik.
export function penaltyTargets(players, kickerTeamId, teams) {
  const attacksRight = teams[kickerTeamId].attacksRight;
  const spot = penaltySpot(attacksRight);
  const goalLineX = attacksRight ? PITCH.length : 0;
  const toward = attacksRight ? 1 : -1; // arah ke gawang yang diserang
  const taker = pickPenaltyTaker(players, kickerTeamId);
  const targets = new Map();
  // 2 Nov (masukan pengguna: pemain berbaris kaku dua kolom): susunan lebih alami.
  //  - beberapa pemain berjaga jauh: 2 bek tim penendang di dekat garis tengah (jaga serangan balik),
  //    1 penyerang tim bertahan di depan (tujuan sapuan)
  //  - sisanya menyebar di tepi kotak: di depan (≥ 18 m dari garis gawang, di luar busur) dan di sisi
  //    kotak (di luar kotak, tetap di belakang titik penalti), dalam beberapa baris dengan geseran kecil
  //    tetap per pemain supaya tidak lurus seperti penggaris.
  const nonKeepers = players.filter((p) => p.id !== taker.id && p.role !== 'GK');
  const deepOf = (p) => p.slotOut?.depth ?? p.slot?.depth ?? 0.3;
  const stayBack = [
    ...nonKeepers.filter((p) => p.teamId === kickerTeamId).sort((a, b) => deepOf(a) - deepOf(b) || a.id.localeCompare(b.id)).slice(0, PENALTY.restDefenders),
    ...nonKeepers.filter((p) => p.teamId !== kickerTeamId).sort((a, b) => deepOf(b) - deepOf(a) || a.id.localeCompare(b.id)).slice(0, PENALTY.outlets),
  ];
  stayBack.forEach((p, i) => {
    const fromGoal = p.teamId === kickerTeamId ? PENALTY.restDistance : PENALTY.outletDistance;
    const y = PITCH.width / 2 + (i % 2 === 0 ? -1 : 1) * (8 + 6 * hash01(`${p.id}:jaga`));
    targets.set(p.id, { x: goalLineX - toward * fromGoal, y });
  });
  const slots = [];
  const dx = PENALTY.outsideDepth - PITCH.penaltySpotDistance;
  const minLat = Math.sqrt(Math.max(0, PENALTY.arcClearance ** 2 - dx ** 2));
  const boxHalf = 20.16;
  // Depan kotak: 3 baris, makin jauh makin renggang.
  [0, 1, 2].forEach((row) => {
    const depth = PENALTY.outsideDepth + row * PENALTY.staggerDepth;
    for (let k = 0; k < 8; k += 1) {
      for (const side of [-1, 1]) {
        const lat = minLat * (row === 0 ? 1 : 0.6) + (k + (row % 2) * 0.5) * PENALTY.slotSpacing * (1 + row * 0.25);
        if (lat > boxHalf + 4) continue;
        slots.push({ x: goalLineX - toward * depth, y: PITCH.width / 2 + side * lat, rank: row * 10 + k });
      }
    }
  });
  // Sisi kotak: di luar kotak, di belakang titik penalti.
  for (const depth of [PITCH.penaltySpotDistance + 1.5, PITCH.penaltySpotDistance + 4.5]) {
    for (const side of [-1, 1]) slots.push({ x: goalLineX - toward * depth, y: PITCH.width / 2 + side * (boxHalf + 1.8), rank: 12 });
  }
  const others = nonKeepers.filter((p) => !stayBack.includes(p)).sort((a, b) => distance(a, spot) - distance(b, spot) || a.id.localeCompare(b.id));
  slots.sort((a, b) => a.rank - b.rank || a.y - b.y);
  if (slots.length < others.length) throw new Error(`penaltyTargets: tempat di tepi kotak kurang (${slots.length} < ${others.length})`);
  const pool = slots.slice(0, Math.min(slots.length, others.length + 6)); // sedikit pilihan lebih, bukan baris rapat
  const used = new Set();
  for (const p of others) {
    let best = -1;
    for (let i = 0; i < pool.length; i += 1) {
      if (used.has(i)) continue;
      if (best < 0 || distance(p, pool[i]) < distance(p, pool[best])) best = i;
    }
    if (best < 0) throw new Error('penaltyTargets: tempat di luar kotak habis');
    used.add(best);
    // Geseran kecil tetap per pemain (bukan acak tiap tick), tetap di luar kotak & busur.
    const jx = (hash01(`${p.id}:px`) - 0.5) * PENALTY.jitter;
    const jy = (hash01(`${p.id}:py`) - 0.5) * PENALTY.jitter;
    const spotP = pool[best];
    let target = { x: spotP.x - toward * Math.abs(jx), y: Math.min(PITCH.width - 1, Math.max(1, spotP.y + jy)) };
    // Guard: geseran tidak boleh membawa pemain masuk busur penalti.
    const fromSpot = distance(target, spot);
    if (fromSpot < PENALTY.arcClearance) {
      const k = PENALTY.arcClearance / Math.max(fromSpot, 1e-6);
      target = { x: spot.x + (target.x - spot.x) * k, y: spot.y + (target.y - spot.y) * k };
    }
    targets.set(p.id, target);
  }
  for (const p of players) {
    if (p.id === taker.id) targets.set(p.id, { x: spot.x - toward * PENALTY.takerGap, y: spot.y });
    else if (p.role === 'GK' && p.teamId !== kickerTeamId) targets.set(p.id, { x: goalLineX - toward * 0.3, y: PITCH.width / 2 });
    else if (p.role === 'GK') targets.set(p.id, slotToPitch(p.slot, p.attacksRight));
  }
  return targets;
}

// Tendangan penalti: pilih sisi, bidik di dalam tiang, meleset dari Finishing + tekanan (Ketenangan).
function penaltyShot(spot, taker, rng, scale) {
  const goalX = taker.attacksRight ? PITCH.length : 0;
  const side = rng.chance(0.5) ? 1 : -1;
  const inset = rng.range(PENALTY.postInsetMin, PENALTY.postInsetMax);
  const aim = { x: goalX, y: PITCH.width / 2 + side * (PITCH.goalWidth / 2 - inset) };
  const pressure = 1 + PENALTY.pressureSpread * (1 - (taker.skills.ketenangan - 1) / 19);
  const spread = blunder(taker, 'shotSpread') * PENALTY.placementScale * pressure * scale;
  return { aim, side, velocity: shotVelocity(spot, aim, taker.attacksRight, rng, spread, shotSpeedFor(taker)) };
}

// Kiper menebak arah tendangan penalti dan melompat. Mengembalikan { target, vx, vy }.
function keeperDive(keeper, shotSide, rng) {
  const t = (v) => (v - 1) / 19;
  const guessRight = rng.chance(PENALTY.guess.low + (PENALTY.guess.high - PENALTY.guess.low) * t(keeper.skills.penempatan ?? 10));
  const side = guessRight ? shotSide : -shotSide;
  const speed = PENALTY.diveSpeed.low + (PENALTY.diveSpeed.high - PENALTY.diveSpeed.low) * t(keeper.skills.refleks ?? 10);
  const target = { x: keeper.x, y: PITCH.width / 2 + side * (PITCH.goalWidth / 2) };
  return { target, vx: 0, vy: side * speed, guessRight };
}

// Bola mati tendangan bebas untuk tim pemegang bola yang dilanggar, di titik pelanggaran.
// Pelanggaran di kotak penalti sendiri seharusnya penalti (tahap 7c): sementara dipindah
// ke tepat di luar kotak.
function freeKickBall(ball, fouled, teams) {
  return freeKickBallAt(ball, clampToPitch(fouled, 0.5), fouled.teamId, teams);
}

// Pelanggaran di kotak penalti lawan si pelanggar → penalti.
function foulInPenaltyArea(fouled, teams) {
  return insideOwnPenaltyArea(fouled, !teams[fouled.teamId].attacksRight);
}

function freeKickBallAt(ball, spot, teamId, teams) {
  return {
    ...ball,
    ...spot,
    vx: 0,
    vy: 0,
    ownerId: null,
    heldTicks: 0,
    holdTarget: 0,
    kickerId: null,
    kickCooldown: 0,
    passTargetId: null,
    passTeamId: null,
    shotTeamId: null,
    offsideFlagIds: [],
    offsideTrueIds: [],
    offsideTeamId: null,
    lastTouchTeamId: teamOther(teams, teamId), // tim pelanggar
    restartTeamId: teamId,
    restartKind: 'freeKick',
    setPieceKind: null,
    z: 0,
    vz: 0,
    crossTeamId: null,
    overTop: false,
    switchPlay: false,
    longBall: false,
    shotKind: null,
  };
}

function freeKickShotVelocity(ball, taker, keeper, rng, scale) {
  const goalX = taker.attacksRight ? PITCH.length : 0;
  const mid = PITCH.width / 2;
  const inner = PITCH.goalWidth / 2 - 0.6;
  const aim = { x: goalX, y: (keeper ? keeper.y : mid) <= mid ? mid + inner : mid - inner };
  const d = distance(ball, aim);
  const speed = shotSpeedFor(taker);
  const angle =
    Math.atan2(aim.y - ball.y, aim.x - ball.x) + rng.normal(0, blunder(taker, 'shotSpread') * FREE_KICK.shotSpreadScale * scale);
  const T = d / speed;
  const vz = (FREE_KICK.arrivalHeight + 0.5 * GRAVITY * T * T) / T;
  return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, vz };
}

function teamOther(teams, teamId) {
  const other = Object.keys(teams).find((id) => id !== teamId);
  if (!other) throw new Error(`teamOther: tim lawan ${teamId} tidak ada`);
  return other;
}

// Posisi bertahan saat tendangan bebas: pagar betis (bila dekat gawang) dan semua lawan ≥ 9,15 m.
// Map playerId → titik, hanya untuk pemain tim bertahan.
function freeKickDefence(ball, defenders, attacksRightOfKicker) {
  const goal = { x: attacksRightOfKicker ? PITCH.length : 0, y: PITCH.width / 2 };
  const toGoal = distance(ball, goal);
  const targets = new Map();
  if (toGoal <= FREE_KICK.wallRange && toGoal > FREE_KICK.distance + 1) {
    const ux = (goal.x - ball.x) / toGoal;
    const uy = (goal.y - ball.y) / toGoal;
    const center = { x: ball.x + ux * FREE_KICK.distance, y: ball.y + uy * FREE_KICK.distance };
    const outfield = defenders.filter((p) => p.role !== 'GK').sort((a, b) => distance(a, center) - distance(b, center) || a.id.localeCompare(b.id));
    outfield.slice(0, FREE_KICK.wallSize).forEach((p, i) => {
      const offset = (i - (FREE_KICK.wallSize - 1) / 2) * FREE_KICK.wallSpacing;
      targets.set(p.id, clampToPitch({ x: center.x - uy * offset, y: center.y + ux * offset }, 0.5));
    });
  }
  return targets;
}

function freeKickNearGoal(ball, owner, teams) {
  const teamId = ball.restartKind === 'freeKick' ? ball.restartTeamId : ball.setPieceKind === 'freeKick' ? owner?.teamId : null;
  if (!teamId) return false;
  const goal = { x: teams[teamId].attacksRight ? PITCH.length : 0, y: PITCH.width / 2 };
  return distance(ball, goal) <= FREE_KICK.crossRange;
}

// Menjaga jarak dari bola mati TANPA mundur ke garis gawang: geser ke samping pada
// kedalaman yang sama (dulu didorong menjauh lurus dari bola, sehingga saat tendangan
// bebas di tepi kotak semua bek menumpuk di garis gawang — masukan 29 Okt).
function pushAway(target, ball, minDistance) {
  const d = distance(target, ball);
  if (d >= minDistance) return target;
  const dx = target.x - ball.x;
  const lateral = Math.sqrt(Math.max(0, minDistance * minDistance - dx * dx));
  const side = target.y - ball.y >= 0 ? 1 : -1;
  let y = ball.y + side * lateral;
  // Kalau sisi itu keluar lapangan, pindah ke sisi seberang.
  if (y < 0.5 || y > PITCH.width - 0.5) y = ball.y - side * lateral;
  return clampToPitch({ x: target.x, y }, 0.5);
}

// ---- Jeda setelah pelanggaran (tahap 7b-2) ----------------------------------
export const FOUL_STOP = Object.freeze({
  waitTicks: 25, // tunggu 2,5 detik setelah eksekutor & pertahanan siap (masukan 29 Okt: terlalu cepat)
  arrivalRadius: 1.8, // meter: yang terlibat dianggap sudah sampai
  takerSettle: 1.0, // meter dari posisinya
  wallSettle: 1.5,
  protestGap: 1.6, // meter dari wasit
  scuffleRing: 1.6, // meter dari titik kejadian (minimum)
  scufflePerPlayer: 0.45, // lingkaran melebar sesuai jumlah pemain, supaya jersey tidak menumpuk
});

// Posisi saat fase insiden: pemrotes & pendebat maju-mundur di depan wasit, peserta
// pertikaian bergerak sesuai gayanya (scuffle.js). Map playerId → titik (hanya yang terlibat).
//   phaseTick: tick sejak jeda dimulai; players: posisi saat ini.
export function incidentTargets(incident, referee, phaseTick = 0, players = []) {
  const targets = new Map();
  if (!incident) return targets;
  const crowded = Boolean(incident.scuffle);
  incident.arguers.forEach((id, i) => targets.set(id, protestTarget(id, i, -1, referee, phaseTick, crowded)));
  incident.protesters.forEach((id, i) => targets.set(id, protestTarget(id, i, 1, referee, phaseTick, crowded)));
  if (incident.scuffle) {
    for (const [id, pt] of scuffleTargets(incident.scuffle, incident.spot, players, phaseTick, incidentProgress(incident))) {
      targets.set(id, pt);
    }
  }
  return targets;
}

// Kemajuan drama 0..1 (0 selama masih menunggu yang terlibat berkumpul).
export function incidentProgress(incident) {
  if (!incident || !(incident.ticks > 0)) return 1;
  return Math.min(1, Math.max(0, 1 - incident.holdLeft / incident.ticks));
}

// Berapa lama peristiwa tekel disimpan untuk digambar (tick).
export const TACKLE_EVENT_TICKS = 30;

// ---- Setelah drama (masukan 29 Okt): pemrotes diam dulu, lalu bubar bertahap ----
export const AFTER_INCIDENT = Object.freeze({
  lingerMin: 8, // tick: diam di tempat terakhir setelah drama selesai
  lingerRange: 17, // + hingga 1,7 dtk (Temperamen, emosi, irama pribadi)
  walkScale: 0.45, // berjalan pelan ke posisinya, tidak berlari
  supportCount: 2, // rekan eksekutor terdekat mendekati bola
  supportDistance: Object.freeze({ lateral: 8, back: 10 }),
});

// Lama seorang pemrotes/peserta pertikaian diam setelah drama (tick).
export function lingerTicks(player) {
  const h = hash01(player.id);
  const temper = normalizeStat(player.skills.temperamen);
  const heat = Math.min(1, 0.6 * temper + (player.discipline?.agitation ?? 0));
  return AFTER_INCIDENT.lingerMin + Math.round(AFTER_INCIDENT.lingerRange * (0.4 * h + 0.6 * heat));
}

// Tujuan pemain setelah drama di jeda tendangan bebas: dua rekan terdekat eksekutor
// mendekati bola (opsi operan pendek), rekan lain berjalan ke bentuk menyerang, lawan ke
// bentuk bertahan tetapi ≥ 9,15 m dari bola. Map id → titik. Pagar betis & eksekutor tidak diatur di sini.
export function freeKickSettleTargets(players, ball, takerId, teams) {
  const kickTeamId = ball.restartTeamId;
  const ar = teams[kickTeamId].attacksRight;
  const targets = new Map();
  const mates = players
    .filter((p) => p.teamId === kickTeamId && p.id !== takerId && p.role !== 'GK')
    .sort((a, b) => distance(a, ball) - distance(b, ball) || a.id.localeCompare(b.id));
  const forward = ar ? 1 : -1;
  const supportSpots = [
    // menyamping (sisi yang lebih lapang), lalu sedikit di belakang bola
    { x: ball.x, y: ball.y + (ball.y < PITCH.width / 2 ? 1 : -1) * AFTER_INCIDENT.supportDistance.lateral },
    { x: ball.x - forward * AFTER_INCIDENT.supportDistance.back * 0.8, y: ball.y + (ball.y < PITCH.width / 2 ? -1 : 1) * 4 },
  ];
  mates.slice(0, AFTER_INCIDENT.supportCount).forEach((p, i) => targets.set(p.id, clampToPitch(supportSpots[i], 1)));
  for (const p of players) {
    if (targets.has(p.id) || p.id === takerId) continue;
    if (p.teamId === kickTeamId) targets.set(p.id, clampToPitch(computeAnchor(p, ball, ar, 'attack'), 0.5));
    else if (p.role === 'GK') targets.set(p.id, clampToPitch(computeAnchor(p, ball, !ar, 'defend'), 0.5));
    else targets.set(p.id, pushAway(clampToPitch(computeAnchor(p, ball, !ar, 'defend'), 0.5), ball, FREE_KICK.distance + 0.5));
  }
  return targets;
}

// ---- Jeda bola keluar (29 Okt): lemparan, tendangan gawang, sepak pojok -----
export const RESTART_PAUSE = Object.freeze({
  waitTicks: Object.freeze({ throwIn: 8, goalKick: 15, corner: 20 }), // setelah eksekutor siap
  minTicks: 15, // pemain lain diberi waktu bergerak ke posisinya
});

// Posisi saat bola keluar: eksekutor di bola, penyerang menyerbu kotak saat pojok,
// pemain lain ke posisi bentuk timnya. Map playerId → titik.
// Peran & slot aktif mengikuti bentuk tim: ≥ 0,5 = bentuk dengan bola, < 0,5 = tanpa bola.
export function applyActiveSlots(players, teams) {
  return players.map((p) => {
    if (p.role === 'GK' || !p.slotIn) return p;
    const blend = teams[p.teamId]?.shapeBlend;
    if (!(blend >= 0 && blend <= 1)) throw new RangeError(`applyActiveSlots: shapeBlend tim ${p.teamId} tidak valid`);
    const inShape = blend >= 0.5;
    const slot = inShape ? p.slotIn : p.slotOut;
    const role = inShape ? p.roleIn : p.roleOut;
    return slot === p.slot && role === p.role ? p : { ...p, slot, role };
  });
}

// Bentuk tim saat bola mati (31 Okt, studi 3-2-5): dulu shapeBlend dibekukan selama jeda, jadi tim yang
// baru kehilangan bola tetap berbaris dalam bentuk DENGAN BOLA saat lawan menendang tendangan gawang —
// lima penyerang 3-2-5 berdiri di jalur tendangan kiper (operan kiper dipotong 22,8%, bawaan 6,9%;
// ±1 gol per laga). Kini selama jeda bentuk bergeser menuju pemilik bola mati, seperti tim sungguhan
// yang menata ulang posisi saat bola keluar.
export function settleShapesAtStoppage(state) {
  const poss = state.ball.restartTeamId ?? null;
  if (poss === null || !state.teams[poss]) return state;
  let changed = false;
  const teams = { ...state.teams };
  for (const [id, team] of Object.entries(state.teams)) {
    if (typeof team.shapeBlend !== 'number') continue;
    const next = blendStep(team.shapeBlend, id === poss ? 1 : 0, team.activeTactics ?? team.tactics);
    if (next !== team.shapeBlend) {
      teams[id] = { ...team, shapeBlend: next };
      changed = true;
    }
  }
  if (!changed) return state;
  return { ...state, teams, players: applyActiveSlots(state.players, teams) };
}

export function restartTargets(players, ball, takerId, teams) {
  const restartTeamId = ball.restartTeamId;
  const ar = teams[restartTeamId].attacksRight;
  const boxRuns =
    ball.restartKind === 'corner'
      ? assignBoxRuns(players, restartTeamId, ball, ar, new Set([takerId]), teams[restartTeamId].tactics?.corner)
      : new Map();
  const targets = new Map();
  const defendId = Object.keys(teams).find((id) => id !== restartTeamId);
  const boxD = ball.restartKind === 'corner' && defendId ? boxDefenseTargets(players, defendId, ball, teams[defendId].attacksRight) : new Map();
  for (const p of players) {
    if (p.id === takerId) {
      targets.set(p.id, clampToPitch(ball, 0.3));
      continue;
    }
    if (boxD.has(p.id)) {
      targets.set(p.id, boxD.get(p.id));
      continue;
    }
    const phase = p.teamId === restartTeamId ? 'attack' : 'defend';
    targets.set(p.id, boxRuns.get(p.id) ?? clampToPitch(computeAnchor(p, ball, teams[p.teamId].attacksRight, phase), 0.5));
  }
  return targets;
}

export function scuffleRadius(count) {
  return Math.max(FOUL_STOP.scuffleRing, count * FOUL_STOP.scufflePerPlayer);
}

// Wasit mendatangi pelaku (untuk kartu) atau titik kejadian. Saat pertikaian memanas, wasit
// masuk ke tengah kerumunan memisahkan; kartu ditunjukkan setelah keadaan reda.
function incidentRefereeSpot(incident, players) {
  if (incident.scuffle && incidentProgress(incident) < 0.7) {
    return scuffleRefereeSpot(incident.scuffle, players, incident.spot);
  }
  const offender = players.find((p) => p.id === incident.offenderId);
  const anchor = incident.cards?.length || incident.card ? offender ?? incident.spot : incident.spot;
  return clampToPitch({ x: anchor.x, y: anchor.y + 2.5 }, 1);
}

// Posisi persiapan tendangan bebas: eksekutor di belakang bola, pagar betis, lawan ≥ 9,15 m
// (digeser ke samping), pemain lain tetap di tempatnya. Map playerId → titik.
export function freeKickPauseTargets(players, ball, takerId, teams) {
  const kickTeamId = ball.restartTeamId;
  const ar = teams[kickTeamId].attacksRight;
  const wall = freeKickDefence(ball, players.filter((p) => p.teamId !== kickTeamId), ar);
  const targets = new Map();
  for (const p of players) {
    if (p.id === takerId) targets.set(p.id, clampToPitch({ x: ball.x + (ar ? -0.7 : 0.7), y: ball.y }, 0.3));
    else if (p.teamId !== kickTeamId && p.role !== 'GK') targets.set(p.id, wall.get(p.id) ?? pushAway({ x: p.x, y: p.y }, ball, FREE_KICK.distance + 0.5));
    else targets.set(p.id, { x: p.x, y: p.y });
  }
  return { targets, wall };
}

// Bola mati yang dibebaskan dari offside saat dimainkan (Laws of the Game, hukum 11).
const OFFSIDE_EXEMPT = Object.freeze(['corner', 'throwIn', 'goalKick', 'penalty']);

// Titik acuan offside di tiap separuh (untuk posisi hakim garis).
function offsideReferences(players, ball) {
  const ref = (attacksRight) => {
    const defenders = players.filter((p) => p.attacksRight !== attacksRight);
    return offsideReferenceX(offsideLine(defenders, attacksRight), ball, attacksRight);
  };
  return { right: ref(true), left: ref(false) };
}

// Posisi kick-off: penendang berdiri di belakang bola di titik tengah, rekannya di
// posisi formasi, lawan di luar lingkaran tengah. Map playerId → titik.
const KICKOFF_TAKER_GAP = 0.7; // meter di belakang bola
const CIRCLE_CLEARANCE = 0.5; // meter di luar lingkaran tengah
export function pickKickoffTaker(players, kickOffTeamId) {
  const center = { x: PITCH.length / 2, y: PITCH.width / 2 };
  const candidates = players
    .filter((p) => p.teamId === kickOffTeamId && p.role !== 'GK')
    .map((p) => ({ p, d: distance(slotToPitch(p.slot, p.attacksRight), center) }))
    .sort((a, b) => (a.p.role === 'ST' ? 0 : 1) - (b.p.role === 'ST' ? 0 : 1) || a.d - b.d || a.p.id.localeCompare(b.p.id));
  if (candidates.length === 0) throw new Error(`pickKickoffTaker: tim ${kickOffTeamId} tanpa pemain lapangan`);
  return candidates[0].p;
}

export function kickoffTargets(players, kickOffTeamId) {
  const center = { x: PITCH.length / 2, y: PITCH.width / 2 };
  const taker = pickKickoffTaker(players, kickOffTeamId);
  const minRadius = PITCH.centerCircleRadius + CIRCLE_CLEARANCE;
  const targets = new Map();
  for (const p of players) {
    if (p.id === taker.id) {
      targets.set(p.id, { x: center.x + (p.attacksRight ? -KICKOFF_TAKER_GAP : KICKOFF_TAKER_GAP), y: center.y });
      continue;
    }
    let spot = slotToPitch(p.slot, p.attacksRight);
    // Semua pemain di separuh sendiri.
    const ownMaxX = PITCH.length / 2 - 0.5;
    if (p.attacksRight && spot.x > ownMaxX) spot = { ...spot, x: ownMaxX };
    if (!p.attacksRight && spot.x < PITCH.length - ownMaxX) spot = { ...spot, x: PITCH.length - ownMaxX };
    // Lawan di luar lingkaran tengah (ke arah gawangnya sendiri).
    if (p.teamId !== kickOffTeamId) {
      const d = distance(spot, center);
      if (d < minRadius) {
        const dir = d > 1e-6 ? { x: (spot.x - center.x) / d, y: (spot.y - center.y) / d } : { x: p.attacksRight ? -1 : 1, y: 0 };
        spot = { x: center.x + dir.x * minRadius, y: center.y + dir.y * minRadius };
      }
    }
    targets.set(p.id, spot);
  }
  return targets;
}

// options.aiTeams: tim yang pergantiannya diatur AI pelatih (bawaan: semua tim; aplikasi web memakai
//   hanya tim lawan, karena tim kandang diatur pengguna).
// options.startSentOff: daftar id pemain yang sudah dikartu merah sejak awal laga (untuk uji &
// kalibrasi "bermain dengan 10 orang"; tidak dipakai di laga biasa).
// Pemahaman taktik (15 Nov). Besaran pada kekurangan pemahaman penuh (d = 1); efek linear terhadap d.
// Garis tinggi tanpa tekanan ke pemegang bola: blok mundur (meter) — lihat gaya tim per tick.
export const HIGH_LINE = Object.freeze({ pressRadius: 6, drop: 8 });

export const UNDERSTANDING = Object.freeze({
  drift: 1.5, // meter: titik bentuk pemain lapangan melenceng paling jauh (kiper tidak; d = 1 → menang 20% vs 33%)
  driftTicks: 100,
  scriptMiss: 0.7, // peluang skema tidak dimulai walau syarat terpenuhi
  stepAbort: 0.15, // peluang skema batal di tiap langkah baru
  blunder: 0.15, // tambahan pengali blunder (keputusan & eksekusi)
  looseCompact: 0.15, // lebar blok bertahan +15%
  lessPress: 0.15, // zona menekan −15%
  dropLine: 1, // meter: blok bertahan mundur
});

// Penguasaan skema (17 Nov, keputusan pengguna: hasil latihan = penguasaan per skema). Skema yang
// belum dilatih lebih canggung: kadang tidak dimulai walau syarat terpenuhi, kadang batal di tengah.
// Penalti × (1 − penguasaan/100): penguasaan 100 = sama persis dengan sebelum fitur ini.
// options.scriptMastery { idTim: { idSkema: 0–100 } }; tim tanpa peta = tidak terpengaruh (klub AI).
// Kotak zona untuk drill (bingkai tim, meter; tim menyerang ke x besar, kiri = y kecil). Sedikit
// menjauh dari garis supaya bola tidak langsung keluar.
const EMPTY_TICK_EVENTS = Object.freeze([]);

export const DRILL_ZONES = Object.freeze({
  sendiriKiri: Object.freeze({ x: [12, 46], y: [4, 30] }),
  sendiriKanan: Object.freeze({ x: [12, 46], y: [38, 64] }),
  lawanKiri: Object.freeze({ x: [58, 96], y: [4, 30] }),
  lawanKanan: Object.freeze({ x: [58, 96], y: [38, 64] }),
});

export const MASTERY = Object.freeze({
  default: 40, // skema pengguna yang belum pernah dilatih
  startMiss: 0.35,
  stepAbort: 0.12,
});

function driftTarget(target, playerId, tick, d) {
  const bucket = Math.floor(tick / UNDERSTANDING.driftTicks);
  const angle = hash01(`${playerId}:${bucket}:a`) * Math.PI * 2;
  const r = UNDERSTANDING.drift * d * hash01(`${playerId}:${bucket}:r`);
  return { x: target.x + Math.cos(angle) * r, y: target.y + Math.sin(angle) * r };
}

function looseStyle(style, d) {
  return {
    ...style,
    compact: (style.compact ?? 1) * (1 + UNDERSTANDING.looseCompact * d),
    pressZone: style.pressZone * (1 - UNDERSTANDING.lessPress * d),
    blockShift: (style.blockShift ?? 0) - UNDERSTANDING.dropLine * d,
  };
}

export function createSimulation(home, away, seed, options = {}) {
  if (!Number.isInteger(seed)) throw new TypeError(`createSimulation: seed harus bilangan bulat, dapat ${seed}`);

  const rng = createRng(seed);
  let state = createMatchState(home, away);
  const teamIds = Object.keys(state.teams);
  const venueTeamId = options.venueTeamId ?? null;
  if (venueTeamId !== null && !teamIds.includes(venueTeamId)) throw new RangeError('createSimulation: id tim kandang tidak valid');
  // Kondisi antar-laga (15 Nov): options.startEnergy { idPemain: 0,2–1 } = tenaga awal (inti & cadangan).
  const startEnergy = options.startEnergy ?? {};
  for (const [id, e] of Object.entries(startEnergy)) if (!(e >= 0.2 && e <= 1)) throw new RangeError(`createSimulation: tenaga awal ${id} di luar 0,2–1 (${e})`);
  state = { ...state, startEnergy, players: state.players.map((p) => ({ ...p, condition: { ...initialCondition(p.skills, rng), energy: startEnergy[p.id] ?? 1 } })) };
  state = { ...state, officials: createOfficials(rng) };
  const aiTeams = new Set(options.aiTeams ?? teamIds);
  // Cedera (14 Nov): RNG sendiri supaya urutan acak laga tidak bergeser; options.injuries = false mematikan.
  const injuriesOn = options.injuries !== false;
  const injuryScale = options.injuryScale ?? 1; // uji: perbesar peluang cedera
  // Pemahaman taktik (15 Nov): options.understanding { idTim: kekurangan 0–1 } — 0 = paham penuh (laga
  // sama persis seperti tanpa opsi ini). Kurang paham → posisi melenceng, skema sering batal, keputusan
  // lebih buruk, pressing kurang kompak. Semua "acak"-nya dari hash (id, waktu), bukan RNG laga.
  const understanding = { ...(options.understanding ?? {}) };
  for (const [id, d] of Object.entries(understanding)) if (!(d >= 0 && d <= 1)) throw new RangeError(`createSimulation: kekurangan pemahaman ${id} di luar 0–1 (${d})`);
  const gap = (teamId) => understanding[teamId] ?? 0;
  const mastery = { ...(options.scriptMastery ?? {}) };
  for (const [id, m] of Object.entries(mastery)) {
    if (!m || typeof m !== 'object') throw new TypeError(`createSimulation: penguasaan skema ${id} tidak valid`);
    for (const [sid, v] of Object.entries(m)) if (!(v >= 0 && v <= 100)) throw new RangeError(`createSimulation: penguasaan ${sid} di luar 0–100 (${v})`);
  }
  // Kecanggungan 0–1 sebuah skema: 0 = dikuasai penuh / tim tanpa peta penguasaan.
  const clumsy = (teamId, scriptId) => (mastery[teamId] ? 1 - (mastery[teamId][scriptId] ?? MASTERY.default) / 100 : 0);
  if (!(injuryScale >= 0)) throw new RangeError(`createSimulation: injuryScale tidak valid ${injuryScale}`);
  const injuryRng = createRng((seed * 7919 + 104729) % 2147483647);
  if (options.startSentOff?.length) {
    const removals = new Map(options.startSentOff.map((id) => [id, { card: 'red', reason: 'test' }]));
    const stats = cloneStats(state.stats);
    for (const id of removals.keys()) {
      const p = state.players.find((q) => q.id === id);
      if (!p) throw new Error(`createSimulation: startSentOff "${id}" tidak ada`);
      stats.reds[p.teamId] += 1;
      stats.straightReds[p.teamId] += 1;
      stats.fouls[p.teamId] += 1; // jaga invariant "kartu ≤ sumber kartu"
    }
    const out = applySendOffs(state.players, [], removals, 0);
    // Sudah di luar lapangan sejak awal: tidak perlu berjalan keluar.
    state = { ...state, ...out, sentOff: out.sentOff.map((p) => ({ ...p, walking: false })), stats };
  }

  state = finishAbandoned(state);

  // Aturan permainan: tim yang kurang dari tujuh pemain tidak dapat melanjutkan.
  // Hasil administratif terpisah dari statistik gol yang benar-benar terjadi.
  function finishAbandoned(s) {
    const short = teamIds.filter((id) => s.players.filter((p) => p.teamId === id).length < SENDOFF.minPlayers);
    if (!short.length || s.abandonment) return s;
    const resultGoals = Object.fromEntries(teamIds.map((id) => [id, short.includes(id) ? 0 : 3]));
    return { ...s, period: 'fulltime', pauseTicks: 0, pauseReason: null, pauseElapsed: 0, incident: null,
      abandonment: { teams: short, reason: 'minPlayers', resultGoals, clock: gameClock(s) } };
  }

  // Hakim garis menilai posisi offside saat seorang pemain memainkan bola.
  // exempt: bola mati yang dibebaskan dari offside (pojok, lemparan, tendangan gawang).
  function markPlay(b, kicker, positions, exempt, officials) {
    const empty = { ...b, offsideFlagIds: [], offsideTrueIds: [], offsideTeamId: null };
    if (exempt) return empty;
    const ar = kicker.attacksRight;
    const defenders = positions.filter((p) => p.teamId !== kicker.teamId);
    const refX = offsideReferenceX(offsideLine(defenders, ar), b, ar);
    const refDepth = ar ? refX : PITCH.length - refX;
    const assistant = assistantFor(officials, ar);
    const misalignment = Math.abs(assistant.x - refX);
    const flagged = [];
    const truly = [];
    for (const p of positions) {
      if (p.teamId !== kicker.teamId || p.id === kicker.id || p.role === 'GK') continue;
      const depth = forwardOf(p, ar);
      if (depth <= PITCH.length / 2) continue; // separuh sendiri: tidak bisa offside
      const margin = depth - refDepth;
      if (margin > 0) truly.push(p.id);
      if (margin < -ASSISTANT.maxError) continue;
      if (rng.chance(flagChance({ margin, misalignment, ketelitian: assistant.skills.ketelitian }))) flagged.push(p.id);
    }
    return { ...b, offsideFlagIds: flagged, offsideTrueIds: truly, offsideTeamId: kicker.teamId };
  }

  // Lari ke belakang garis bek: lanjutkan, akhiri, atau mulai lari baru.
  // Hanya untuk tim yang sedang menguasai bola; satu pelari per tim.
  function updateRunner(team, owner, ball, players, line, runCooldowns) {
    const endRun = () => {
      if (team.runnerId !== null) runCooldowns.set(team.runnerId, RUN_COOLDOWN_TICKS);
      Object.assign(team, { runnerId: null, runTarget: null, runTicks: 0 });
    };
    const inPossession = owner !== null && owner.teamId === team.id;

    if (team.runnerId !== null) {
      // Operan sudah datang ke pelari: dia kini penerima (pengejar), larinya selesai.
      if (ball.passTargetId === team.runnerId) return endRun();
      team.runTicks += 1;
      const stillOn =
        inPossession && owner.id !== team.runnerId && team.chaserId !== team.runnerId && team.runTicks <= RUN_MAX_TICKS;
      if (!stillOn) endRun();
      return undefined;
    }

    if (!inPossession || !rng.chance(Math.min(1, RUN_START_CHANCE * (team.runScale ?? 1)))) return undefined;
    const pick = pickRunner({
      teammates: players.filter((p) => p.teamId === team.id),
      holder: owner,
      defenders: players.filter((p) => p.teamId !== team.id),
      ballPoint: ball,
      attacksRight: team.attacksRight,
    });
    if (pick && Number.isFinite(line)) {
      Object.assign(team, { runnerId: pick.player.id, runTarget: pick.target, runTicks: 0 });
      return team.id; // lari baru dimulai
    }
    return undefined;
  }

  // 0. Persiapan kick-off (awal babak / setelah gol): jam berhenti, semua pemain
  //    berjalan ke posisi formasinya. Hitung mundur tunggu baru berjalan setelah
  //    semua sampai (atau setelah MAX_RETURN_TICKS, supaya tidak menunggu selamanya).
  // Pergantian pemain saat bola mati di babak 2 (AI pelatih mengantrikan di awal jeda).
  // Eksekutor bola mati yang diganti digantikan pemain masuk.
  // Cedera (14 Nov): pemain cedera boleh diganti di bola mati babak MANA PUN; antrean biasa di
  // babak 1 tetap menunggu babak 2.
  function substituteAtStoppage(prev, tick) {
    if (prev.period !== 'second' && prev.period !== 'first') return prev;
    let next = prev;
    if (prev.pauseElapsed === 0) {
      for (const id of teamIds) {
        next = handleInjured(next, id, tick, aiTeams.has(id));
        if (next.abandonment) return next;
      }
      if (prev.period === 'second') {
        const minute = gameClock(next).minute;
        for (const id of teamIds) if (aiTeams.has(id)) next = aiSubstitutions(next, id, minute);
      }
    }
    const injuredIds = new Set(next.players.filter((p) => p.injury).map((p) => p.id));
    const due = (q) => prev.period === 'second' || injuredIds.has(q.outId);
    if (!teamIds.some((id) => next.teams[id].subQueue.some(due))) return next;
    next = applySubstitutions(next, tick, undefined, prev.period === 'second' ? null : injuredIds);
    // Injury/send-off can reslot a formation before substitutions; use the actual
    // executed queue, not the player's old slot, when transferring restart ownership.
    const replaced = new Map((next.subNotices ?? [])
      .filter((n) => n.tick === tick && n.status === 'masuk')
      .map((n) => [n.outId, n.inId]));
    if (next.incident?.takerId && replaced.has(next.incident.takerId)) {
      next = { ...next, incident: { ...next.incident, takerId: replaced.get(next.incident.takerId) } };
    }
    if (next.ball.ownerId !== null && replaced.has(next.ball.ownerId)) next = { ...next, ball: { ...next.ball, ownerId: replaced.get(next.ball.ownerId) } };
    return next;
  }

  // Pemain cedera yang belum diantrikan keluar: tim AI (atau pengguna yang diam lewat masa tenggang)
  // diganti otomatis; tanpa jatah/cadangan sah → keluar tanpa pengganti.
  function handleInjured(state0, teamId, tick, isAi) {
    let next = state0;
    const hurt = next.players.filter((p) => p.teamId === teamId && p.injury && (!next.teams[teamId].subQueue.some((q) => q.outId === p.id) || !hasSubWindow(next, next.teams[teamId])));
    for (const p of hurt) {
      if (!isAi && tick - p.injury.tick < INJURY.userGraceTicks) continue;
      if (!hasSubWindow(next, next.teams[teamId])) {
        const index = next.teams[teamId].subQueue.findIndex((q) => q.outId === p.id);
        if (index >= 0) next = cancelSub(next, teamId, index);
      }
      const team = next.teams[teamId];
      const free = team.bench.filter((b) => !team.subQueue.some((q) => q.inId === b.id));
      const pool = p.role === 'GK' ? free.filter((b) => b.role === 'GK') : free.filter((b) => b.role !== 'GK');
      const pick = pool.find((b) => roleLine(b.role) === roleLine(p.role)) ?? pool[0];
      if (pick && hasSubWindow(next, team) && substitutionErrors(next, teamId, p.id, pick.id).length === 0) {
        next = queueSub(next, teamId, p.id, pick.id);
        continue;
      }
      const out = applySendOffs(next.players, next.sentOff, new Map([[p.id, { card: 'injury', reason: 'cedera' }]]), tick);
      const players = reslotTeam(out.players, teamId, next.teams[teamId].activeTactics, next.teams[teamId].shapeBlend);
      let ball = next.ball;
      if (ball.ownerId === p.id) {
        const mate = players.filter((q) => q.teamId === teamId && q.role !== 'GK').sort((a, b) => distance(a, ball) - distance(b, ball) || a.id.localeCompare(b.id))[0];
        ball = { ...ball, ownerId: mate?.id ?? null };
      }
      let incident = next.incident;
      if (incident?.takerId === p.id) {
        const mate = players.filter((q) => q.teamId === teamId && q.role !== 'GK').sort((a, b) => distance(a, ball) - distance(b, ball) || a.id.localeCompare(b.id))[0];
        incident = { ...incident, takerId: mate?.id ?? null };
      }
      next = finishAbandoned({ ...next, players, sentOff: out.sentOff, ball, incident });
      if (next.abandonment) return next;
    }
    return next;
  }

  function stepPause(prevRaw, tick, stats) {
    const substituted = substituteAtStoppage(prevRaw, tick);
    if (substituted.abandonment) return { ...substituted, tick };
    const prev = settleShapesAtStoppage(substituted);
    stats = { ...stats, subs: { ...prev.stats.subs } };
    const reason = prev.pauseReason;
    const incident = prev.incident;
    const inIncident = incident !== null && incident.holdLeft > 0;
    let targets;
    let wall = new Map();
    if (reason === 'penalty') targets = penaltyTargets(prev.players, prev.ball.restartTeamId, prev.teams);
    else if (reason === 'restart') targets = restartTargets(prev.players, prev.ball, incident?.takerId, prev.teams);
    else if (reason === 'foul') ({ targets, wall } = freeKickPauseTargets(prev.players, prev.ball, incident?.takerId, prev.teams));
    else targets = kickoffTargets(prev.players, prev.ball.restartTeamId);
    // Fase insiden: yang terlibat mendatangi wasit / berkumpul; yang lain sudah mulai bersiap.
    const involved = inIncident ? incidentTargets(incident, prev.officials.referee, prev.pauseElapsed, prev.players) : new Map();
    // Setelah drama: yang terlibat diam dulu di tempatnya, lalu berjalan pelan. Di tendangan bebas,
    // rekan terdekat mendekati bola dan yang lain berjalan ke bentuk timnya; peluit tidak menunggu mereka.
    const afterDrama = incident !== null && !inIncident && incident.dramaEndAt !== undefined;
    const involvedIds = afterDrama
      ? new Set([...incident.protesters, ...incident.arguers, ...(incident.scuffle?.ids ?? [])])
      : new Set();
    const settleTargets =
      afterDrama && reason === 'foul' ? freeKickSettleTargets(prev.players, prev.ball, incident.takerId, prev.teams) : new Map();
    const sinceDrama = afterDrama ? prev.pauseElapsed - incident.dramaEndAt : 0;

    const players = prev.players.map((player) => {
      let target = involved.get(player.id) ?? targets.get(player.id);
      let moveOptions = {};
      const special = player.id === incident?.takerId || wall.has(player.id);
      if (afterDrama && !special) {
        if (involvedIds.has(player.id) && sinceDrama < lingerTicks(player)) {
          target = { x: player.x, y: player.y }; // masih berdiri, belum mau pergi
        } else if (settleTargets.has(player.id)) {
          target = settleTargets.get(player.id);
          moveOptions = { speedScale: AFTER_INCIDENT.walkScale };
        } else if (involvedIds.has(player.id)) {
          moveOptions = { speedScale: AFTER_INCIDENT.walkScale };
        }
      }
      const body = stepBody(player, target, DT, moveOptions);
      const condition = driftConfidence(
        { ...player.condition, energy: drainEnergy(player, Math.hypot(body.vx, body.vy), DT) },
        DT,
      );
      return {
        ...player,
        ...body,
        target,
        task: 'shape',
        tackleCooldown: Math.max(0, player.tackleCooldown - 1),
        reactionDelay: 0,
        condition,
        discipline: calmDown(player.discipline, DT),
      };
    });
    stats.pauseTicks += 1;

    const near = (p, t, d) => distance(p, t) <= d && Math.hypot(p.vx, p.vy) <= SETTLE_SPEED;
    // Drama baru berjalan setelah yang terlibat sampai (atau setelah menunggu terlalu lama).
    let nextIncident = incident;
    if (inIncident) {
      // Sasaran yang terlibat terus bergerak, jadi "sampai" = cukup dekat: peserta pertikaian
      // dengan kerumunannya, pemrotes dengan wasit.
      const scuffleIds = new Set(incident.scuffle?.ids ?? []);
      const arrived = players.every((p) => {
        if (!involved.has(p.id)) return true;
        if (scuffleIds.has(p.id)) return distance(p, involved.get(p.id)) <= SCUFFLE_MOVE.arrivalRadius;
        return distance(p, involved.get(p.id)) <= PROTEST_MOVE.arrivalRadius;
      });
      nextIncident =
        arrived || incident.waited >= INCIDENT.arrivalCap
          ? { ...incident, holdLeft: incident.holdLeft - 1 }
          : { ...incident, waited: incident.waited + 1 };
      if (nextIncident.holdLeft === 0) nextIncident = { ...nextIncident, dramaEndAt: prev.pauseElapsed + 1 };
    }
    let settled;
    if (inIncident) {
      settled = false;
    } else if (prev.pauseElapsed >= (incident ? MAX_INCIDENT_TICKS : 0) + MAX_RETURN_TICKS) {
      settled = true; // jangan menunggu selamanya
    } else if (reason === 'restart') {
      const taker = players.find((p) => p.id === incident?.takerId);
      settled = prev.pauseElapsed >= RESTART_PAUSE.minTicks && (!taker || near(taker, targets.get(taker.id), FOUL_STOP.takerSettle));
    } else if (reason === 'foul') {
      settled = players.every((p) => {
        if (p.id === incident?.takerId) return near(p, targets.get(p.id), FOUL_STOP.takerSettle);
        if (wall.has(p.id)) return near(p, wall.get(p.id), FOUL_STOP.wallSettle);
        if (p.teamId !== prev.ball.restartTeamId && p.role !== 'GK') return distance(p, prev.ball) >= FREE_KICK.distance - 0.3;
        return true;
      });
    } else if (reason === 'penalty') {
      // Pemain yang berjaga jauh (garis tengah / depan) tidak perlu sampai: cukup sudah keluar kotak.
      const ar = prev.teams[prev.ball.restartTeamId].attacksRight;
      const goalX = ar ? PITCH.length : 0;
      const outsideBox = (p) => Math.abs(goalX - p.x) >= PITCH.penaltyAreaDepth + 1 || Math.abs(p.y - PITCH.width / 2) >= 21;
      settled = players.every((p) => {
        const t = targets.get(p.id);
        if (Math.abs(goalX - t.x) > 30) return outsideBox(p);
        return near(p, t, SETTLE_DISTANCE);
      });
    } else {
      settled = players.every((p) => near(p, targets.get(p.id), SETTLE_DISTANCE));
    }
    // Bola mati menunggu pemain yang dikartu merah / diganti benar-benar keluar lapangan.
    const leaving = (stillLeaving(prev.sentOff) || stillLeaving(prev.subbedOff)) && prev.pauseElapsed < SENDOFF.waitTicks;
    if (leaving) settled = false;
    const pauseTicks = settled ? prev.pauseTicks - 1 : prev.pauseTicks;
    const done = pauseTicks === 0;

    // Wasit: ke titik tengah saat kick-off; mendatangi kejadian saat insiden; dekat bola saat bola mati lain.
    const kickoffLike = reason === 'kickoff' || reason === 'goal';
    const refTarget = inIncident ? incidentRefereeSpot(incident, prev.players) : null;
    const officials = stepOfficials(prev.officials, prev.ball, offsideReferences(players, prev.ball), kickoffLike, DT, refTarget);
    const doneKind = reason === 'penalty' ? 'penalty' : reason === 'foul' ? 'freeKick' : 'kickoff';
    // Lemparan, pojok, tendangan gawang: tanpa peluit.
    const whistleDone = reason === 'restart' ? prev.whistle : { tick, kind: doneKind, teamId: prev.ball.restartTeamId };
    return {
      ...prev,
      tick,
      players,
      // Peluit: siapa pun yang belum sampai garis dianggap sudah keluar (batas tunggu).
      sentOff: done ? stepSentOff(prev.sentOff, DT).map((p) => ({ ...p, walking: false })) : stepSentOff(prev.sentOff, DT),
      subbedOff: done
        ? stepSentOff(prev.subbedOff ?? [], DT).map((p) => ({ ...p, walking: false }))
        : stepSentOff(prev.subbedOff ?? [], DT),
      stats,
      officials,
      pauseTicks,
      pauseReason: done ? null : reason,
      pauseElapsed: done ? 0 : prev.pauseElapsed + 1,
      incident: done ? null : nextIncident,
      whistle: done ? whistleDone : prev.whistle,
    };
  }

  // Satu tick permainan (dipanggil hanya saat babak sedang berjalan).
  function advance() {
    const prev = state;
    const tick = prev.tick + 1;
    const stats = cloneStats(prev.stats);

    if (prev.pauseTicks > 0) {
      state = stepPause(prev, tick, stats);
      return state;
    }

    const teams = Object.fromEntries(teamIds.map((id) => [id, { ...prev.teams[id] }]));
    const byId = new Map(prev.players.map((p) => [p.id, p]));
    let ball = { ...prev.ball };
    let lastGoal = prev.lastGoal;
    let whistle = prev.whistle;
    let pause = { pauseTicks: 0, pauseReason: null, pauseElapsed: 0, incident: null };

    const cooldownOverrides = new Map();
    // Disiplin yang berubah di tick ini (pelanggaran, kartu, emosi), diterapkan saat pemain bergerak.
    const disciplineUpdates = new Map();
    const disciplineOf = (p) => disciplineUpdates.get(p.id) ?? p.discipline;
    // Kartu merah di tick ini (7c): id → { card, reason }. Pemain dikeluarkan di akhir tick.
    const sendOffs = new Map();
    const sendOff = (player, card, reason) => {
      if (sendOffs.has(player.id)) return;
      sendOffs.set(player.id, { card, reason });
      stats.reds[player.teamId] += 1;
      if (card === 'red') stats.straightReds[player.teamId] += 1;
    };
    // Kartu kuning (pelanggaran, protes, pertikaian). Kuning kedua = kartu merah.
    const book = (player, reason) => {
      const d = disciplineOf(player);
      if (d.yellows === 0) {
        disciplineUpdates.set(player.id, raiseAgitation({ ...d, yellows: 1 }, player.skills, AGITATION.booked, false));
        stats.yellows[player.teamId] += 1;
        return 'yellow';
      }
      stats.secondYellows[player.teamId] += 1;
      sendOff(player, 'secondYellow', reason);
      return 'secondYellow';
    };
    const heat = (player, amount) => disciplineUpdates.set(player.id, raiseAgitation(disciplineOf(player), player.skills, amount));
    // Terapkan hasil insiden: statistik, kartu protes/pertikaian, emosi. Mengembalikan data insiden untuk jeda.
    const applyIncident = (result, base) => {
      const cards = [];
      for (const id of result.protesters) {
        const p = byId.get(id);
        stats.protests[p.teamId] += 1;
        heat(p, INCIDENT.protestAgitation);
      }
      for (const id of result.arguers) heat(byId.get(id), INCIDENT.protestAgitation);
      // Pemain yang sudah dikartu merah di tick ini tidak dikartu lagi.
      for (const id of result.dissent) {
        if (sendOffs.has(id)) continue;
        const p = byId.get(id);
        stats.dissentYellows[p.teamId] += 1;
        cards.push({ id, card: book(p, 'protest'), reason: 'protest' });
      }
      if (result.scuffle) {
        stats.scuffles += 1;
        for (const id of result.scuffle.ids) heat(byId.get(id), INCIDENT.scuffleAgitation);
        for (const id of result.scuffle.sentOff ?? []) {
          if (sendOffs.has(id)) continue;
          const p = byId.get(id);
          stats.scuffleReds[p.teamId] += 1;
          sendOff(p, 'red', 'violent');
          cards.push({ id, card: 'red', reason: 'violent' });
        }
        for (const id of result.scuffle.booked) {
          if (sendOffs.has(id)) continue;
          const p = byId.get(id);
          stats.scuffleYellows[p.teamId] += 1;
          cards.push({ id, card: book(p, 'scuffle'), reason: 'scuffle' });
        }
      }
      // Kartu merah: wasit butuh waktu lebih (kartu, protes, pemain berjalan keluar).
      const anyRed = sendOffs.size > 0;
      return {
        ...base,
        protesters: result.protesters,
        arguers: result.arguers,
        dissent: result.dissent,
        scuffle: result.scuffle ? { ...result.scuffle, styles: assignScuffleStyles(result.scuffle, prev.players) } : null,
        cards,
        ticks: Math.min(INCIDENT.maxHoldTicks, result.ticks + (anyRed ? INCIDENT.redTicks : 0)),
      };
    };
    const runCooldowns = new Map();
    // Tim yang penyerangnya baru mulai berlari di tick ini: lawan butuh waktu membacanya.
    const runStartedBy = new Set();
    const stumbled = new Set();
    // Fase pojok dimulai saat eksekusi, bukan saat bola keluar. Berakhir ketika bola mati
    // atau lawan mengontrol bola; blok dan tepisan tanpa penguasaan tidak mengakhirinya.
    const endCornerPhase = (possessingTeamId = null) => {
      for (const id of teamIds) if (id !== possessingTeamId) teams[id].cornerAt = null;
    };
    // Tembakan selama fase pojok (termasuk rebound langsung).
    const cornerShot = (teamId) => {
      const at = teams[teamId].cornerAt;
      if (at === null || at === undefined || tick - at > CORNER_WINDOW_TICKS) return false;
      stats.corners[teamId].shots += 1;
      return true;
    };
    // Peristiwa tekel untuk tampilan (29 Okt: tekel kurang terasa): won | beaten | foul.
    const tackleEvents = (prev.tackleEvents ?? []).filter((e) => tick - e.tick <= TACKLE_EVENT_TICKS);
    // Siapa yang melepas bola di tick ini (operan, tembakan, tekel): pemain lain
    // butuh waktu reaksi (stat Antisipasi) sebelum mengubah arah larinya.
    let ballReleasedBy = null;
    let screenedKeeperId = null; // kiper yang pandangannya terhalang pada tembakan tick ini
    const dives = new Map(); // kiper yang melompat menebak arah penalti: id → { target, vx, vy }

    // Kondisi (tahap 6): skor & menit untuk konteks, dan peristiwa percaya diri
    // yang dikumpulkan sepanjang tick lalu diterapkan di akhir.
    const philosophies = Object.fromEntries(teamIds.map((id) => [id, getPhilosophy(teams[id].philosophy)]));
    const match = { goals: prev.stats.goals, minute: gameClock(prev).minute, teamIds, philosophies, understanding, venueTeamId };
    // Taktik aktif tiap tim: tim yang diatur AI menyesuaikan diri (kalah jumlah → garis rendah);
    // tim pengguna memakai taktiknya apa adanya. Lalu gaya efektif tick ini, termasuk jendela
    // transisi (baru kehilangan / merebut bola).
    const styles = {};
    for (const id of teamIds) {
      const other = teamIds.find((t) => t !== id);
      teams[id].activeTactics = aiTeams.has(id)
        ? coachTactics(teams[id].baseTactics, {
            own: prev.players.filter((p) => p.teamId === id).length,
            opponents: prev.players.filter((p) => p.teamId === other).length,
            goalsFor: match.goals[id],
            goalsAgainst: match.goals[other],
            minute: match.minute,
          })
        : teams[id].tactics;
      const since = (at) => (at === null || at === undefined ? Infinity : tick - at);
      styles[id] = teamStyle(teams[id].activeTactics, since(teams[id].lostAt), since(teams[id].wonAt));
      if (gap(id) > 0) styles[id] = looseStyle(styles[id], gap(id));
      // Garis tinggi (15 Nov, keseimbangan Gegenpress): bola lawan TIDAK ditekan → blok mundur sementara
      // supaya tidak mudah dilewati bola lambung ke belakang (prinsip "bola bebas → turun").
      // Uji 40 laga vs 4-3-3 cepat: Gegenpress M9/K24 (kebobolan 2,95) → M18/K15 (2,35).
      if (styles[id].blockShift > 0) {
        const holder = prev.ball.ownerId !== null ? prev.players.find((p) => p.id === prev.ball.ownerId) : null;
        if (holder && holder.teamId !== id && !prev.players.some((p) => p.teamId === id && distance(p, holder) < HIGH_LINE.pressRadius)) {
          styles[id] = { ...styles[id], blockShift: styles[id].blockShift - HIGH_LINE.drop };
        }
      }
      teams[id].runScale = styles[id].runScale;
    }
    match.styles = styles;
    match.setPieces = Object.fromEntries(
      teamIds.map((id) => [id, { corner: teams[id].activeTactics.corner, freeKick: teams[id].activeTactics.freeKick }]),
    );
    match.crossScale = Object.fromEntries(teamIds.map((id) => [id, styles[id].crossScale]));

    // Strategi detil (2 Nov): mulai / majukan / batalkan skrip tiap tim. Perintah untuk pemegang bola
    // masuk ke match.scriptOrders dan dijalankan di keputusan pemegang bola (fisika tetap berlaku).
    match.scriptOrders = {};
    const bumpScript = (teamId, scriptId, key) => {
      stats.scripts[teamId][key] += 1;
      const m = (stats.scriptById[teamId] ??= {});
      const c = (m[scriptId] ??= { started: 0, completed: 0, aborted: 0, shots: 0 });
      c[key] += 1;
    };
    match.bumpScript = bumpScript;
    {
      const holderNow = ball.ownerId !== null ? byId.get(ball.ownerId) : null;
      const inPoss = holderNow?.teamId ?? ball.passTeamId ?? ball.crossTeamId ?? ball.shotTeamId ?? ball.restartTeamId ?? null;
      for (const id of teamIds) {
        const team = teams[id];
        const scripts = team.activeTactics?.scripts ?? [];
        const endScript = (outcome) => {
          if (!team.script) return;
          bumpScript(id, team.script.id, outcome);
          team.scriptCooldowns = { ...(team.scriptCooldowns ?? {}), [team.script.id]: tick + SCRIPT.cooldownTicks };
          team.script = null;
        };
        if (team.script) {
          const lost = inPoss !== id || ball.restartKind !== null;
          if (lost) {
            endScript(team.script.step >= (scripts.find((x) => x.id === team.script.id)?.steps.length ?? 0) && !team.script.order ? 'completed' : 'aborted');
            continue;
          }
          let run = team.script;
          if (run.lastPass && !run.lastPass.received && ball.ownerId === run.lastPass.to) run = { ...run, lastPass: { ...run.lastPass, received: true } };
          const script = scripts.find((x) => x.id === run.id);
          const res = advanceScript(script, run, { tick, byId, attacksRight: team.attacksRight });
          // Kurang paham: tiap langkah baru berpeluang dibatalkan (pemain lupa urutannya).
          if (!res.ended && res.run && res.run.step > run.step && gap(id) > 0 && hash01(`${run.id}:${tick}:langkah`) < UNDERSTANDING.stepAbort * gap(id)) {
            endScript('aborted');
            continue;
          }
          // Belum dikuasai: langkah baru bisa gagal dieksekusi.
          if (!res.ended && res.run && res.run.step > run.step && clumsy(id, run.id) > 0 && hash01(`${run.id}:${tick}:kuasa`) < MASTERY.stepAbort * clumsy(id, run.id)) {
            endScript('aborted');
            continue;
          }
          if (res.ended) {
            team.script = run;
            endScript('aborted');
            continue;
          }
          team.script = res.run;
          if (res.finished && Object.keys(res.run.runs).every((pid) => !byId.get(pid) || distance(byId.get(pid), res.run.runs[pid]) <= SCRIPT.arriveRadius || tick - res.run.stepTick > 20)) {
            endScript('completed');
            continue;
          }
        } else if (scripts.length > 0 && holderNow && holderNow.teamId === id && ball.restartKind === null && ball.setPieceKind === null) {
          const weights = zoneWeights(toTeamFrame(ball, team.attacksRight));
          const zone = Object.entries(weights).sort((x, y) => y[1] - x[1])[0][0];
          const anchorOf = (pl) => computeAnchor({ ...pl, slot: zonedSlot(pl, team.activeTactics, 'in', weights) }, ball, team.attacksRight, 'attack', styles[id]);
          let started = tryStartScript(scripts, { tick, ownerId: holderNow.id, zone, anchorOf, byId, cooldowns: team.scriptCooldowns });
          // Kurang paham: pemain tidak "membaca" bahwa skema seharusnya dimulai.
          if (started && gap(id) > 0 && hash01(`${started.id}:${tick}`) < UNDERSTANDING.scriptMiss * gap(id)) {
            team.scriptCooldowns = { ...(team.scriptCooldowns ?? {}), [started.id]: tick + SCRIPT.cooldownTicks };
            started = null;
          }
          // Belum dikuasai: pemain kadang tidak sigap memulai skema.
          if (started && clumsy(id, started.id) > 0 && hash01(`${started.id}:${tick}:kuasaMulai`) < MASTERY.startMiss * clumsy(id, started.id)) {
            team.scriptCooldowns = { ...(team.scriptCooldowns ?? {}), [started.id]: tick + SCRIPT.cooldownTicks };
            started = null;
          }
          if (started) {
            bumpScript(id, started.id, 'started');
            const res = advanceScript(scripts.find((x) => x.id === started.id), started, { tick, byId, attacksRight: team.attacksRight });
            team.script = res.ended ? null : res.run;
          }
        }
        if (team.script?.order) match.scriptOrders[id] = team.script.order;
      }
    }
    // Kelompok (2 Nov): aktif bila bola di zona kelompok & dipegang anggota, dan tidak ada skema berjalan.
    match.groupOf = {};
    {
      const holderNow = ball.ownerId !== null ? byId.get(ball.ownerId) : null;
      if (holderNow && ball.setPieceKind === null && ball.restartKind === null) {
        const team = teams[holderNow.teamId];
        const groups = team.activeTactics?.groups ?? [];
        if (groups.length > 0 && !team.script) {
          const weights = zoneWeights(toTeamFrame(ball, team.attacksRight));
          const zone = Object.entries(weights).sort((x, y) => y[1] - x[1])[0][0];
          const g = activeGroup(groups, zone, holderNow.id);
          if (g) match.groupOf[holderNow.teamId] = g;
        }
      }
    }
    const tempoOf = (player) => philosophies[player.teamId].tempo * styles[player.teamId].tempo;
    const events = [];
    const note = (playerId, event) => events.push([playerId, event]);
    // Penanda khusus log rekaman (17 Nov): TIDAK masuk events (tidak menyentuh pstats/kepercayaan diri).
    const flags = [];

    // 1. Duel dan keputusan pemegang bola.
    if (ball.ownerId !== null) {
      const holder = byId.get(ball.ownerId);
      if (!holder) throw new Error(`step: pemegang bola ${ball.ownerId} tidak ditemukan`);
      ball.heldTicks += 1;

      const opponents = prev.players.filter((p) => p.teamId !== holder.teamId);
      // Bola di tangan kiper tidak boleh ditekel.
      // Pemain yang sudah dikartu kuning lebih jarang mencoba tekel (fouls.js: cautionScale).
      // Eksekutor tendangan bebas yang sedang bersiap tidak boleh ditekel.
      const freeKickSetup =
        ball.setPieceKind === 'freeKick' || ball.setPieceKind === 'penalty' || ball.setPieceKind === 'throwIn' || ball.setPieceKind === 'corner';
      const tackler =
        isKeeperHandling(holder, ball) || freeKickSetup
          ? null
          : pickTackler(holder, opponents, rng, (p) =>
              insideOwnPenaltyArea(holder, p.attacksRight) ? cautionScale(p) * boxAttemptScale(p) : cautionScale(p),
            );
      let tackled = false;
      const setPiece = ball.setPieceKind;

      if (tackler) {
        stats.tackles[tackler.teamId].attempted += 1;
        const won = rng.chance(tackleSuccessChance(tackler, holder));
        const fromBehind = isFromBehind(tackler, holder);
        const trailingLate = match.minute >= 70 && match.goals[tackler.teamId] < match.goals[holder.teamId];
        let foulStopsPlay = false;

        const inOwnBox = insideOwnPenaltyArea(holder, tackler.attacksRight);
        if (rng.chance(foulChance(tackler, { won, fromBehind, trailingLate, inOwnBox }))) {
          const referee = prev.officials.referee;
          const breaking = isLastMan(tackler, holder, prev.players) || isBreakaway(holder, opponents, holder.attacksRight);
          const kind = breaking ? 'tactical' : fromBehind ? 'fromBehind' : 'reckless';
          // Kartu merah langsung (7c): menggagalkan peluang gol, atau tekel sangat keras.
          const dogso = isDogso(tackler, holder, prev.players, foulInPenaltyArea(holder, teams), isBreakaway(holder, opponents, holder.attacksRight));
          const straightRed = rng.chance(straightRedChance(referee, tackler, { dogso, fromBehind }));
          const yellow = !straightRed && rng.chance(yellowChance(referee, kind, tackler));
          if (rng.chance(callChance(referee, holder, yellow || straightRed))) {
            stats.fouls[tackler.teamId] += 1;
            const tacklerDiscipline = disciplineOf(tackler);
            disciplineUpdates.set(tackler.id, { ...tacklerDiscipline, fouls: tacklerDiscipline.fouls + 1 });
            let card = null;
            if (straightRed) {
              card = 'red';
              sendOff(tackler, 'red', dogso ? 'dogso' : 'serious');
            } else if (yellow) {
              card = book(tackler, 'foul');
            }
            disciplineUpdates.set(holder.id, raiseAgitation(disciplineOf(holder), holder.skills, AGITATION.fouled));
            note(tackler.id, 'beaten');

            const sentOffNow = card === 'red' || card === 'secondYellow';
            if (!won && !sentOffNow && advantageApplies(holder, opponents, tackler.id)) {
              // Keuntungan: tim yang dilanggar tetap menyerang; kartu tetap diberikan.
              stats.advantages[holder.teamId] += 1;
              whistle = { tick, kind: 'advantage', teamId: tackler.teamId, playerId: tackler.id, card };
            } else {
              foulStopsPlay = true;
              endCornerPhase();
              const penalty = foulInPenaltyArea(holder, teams);
              // Jeda setelah peluit (7b-2): kartu, protes, pertikaian, lalu persiapan bola mati.
              const incident = applyIncident(
                resolveIncident(rng, {
                  kind: 'foul',
                  offender: tackler,
                  fouled: holder,
                  card,
                  hard: card !== null || fromBehind,
                  penalty,
                  spot: { x: holder.x, y: holder.y },
                  referee,
                  players: prev.players,
                }),
                { kind: 'foul', offenderId: tackler.id, fouledId: holder.id, card, penalty, spot: { x: holder.x, y: holder.y } },
              );
              if (penalty) {
                ball = penaltyBall(ball, holder.teamId, teams);
                stats.penalties[holder.teamId].awarded += 1;
                pause = setPiecePause('penalty', KICKOFF_WAIT_TICKS, incident);
              } else {
                ball = freeKickBall(ball, holder, teams);
                stats.freeKicks[holder.teamId].awarded += 1;
                pause = setPiecePause('foul', FOUL_STOP.waitTicks, { ...incident, takerId: holder.id });
              }
              for (const id of teamIds) teams[id].chaserId = null;
              whistle = { tick, kind: 'foul', teamId: tackler.teamId, playerId: tackler.id, card, penalty };
            }
          } else {
            stats.foulsUnseen[tackler.teamId] += 1;
          }
        }

        {
          const d = distance(tackler, holder) || 1;
          tackleEvents.push({
            tick,
            kind: foulStopsPlay ? 'foul' : won ? 'won' : 'beaten',
            tacklerId: tackler.id,
            holderId: holder.id,
            x: holder.x,
            y: holder.y,
            dx: (holder.x - tackler.x) / d,
            dy: (holder.y - tackler.y) / d,
          });
        }
        if (foulStopsPlay) {
          cooldownOverrides.set(tackler.id, BEATEN_COOLDOWN_TICKS);
          tackled = true; // bola mati: pemegang bola tidak memutuskan apa-apa
        } else if (won) {
          stats.tackles[tackler.teamId].won += 1;
          note(tackler.id, 'tackleWon');
          note(holder.id, 'dispossessed');
          ball = releaseBall(ball, holder, looseBallVelocity(tackler, holder, rng), { lastTouchTeamId: tackler.teamId });
          cooldownOverrides.set(tackler.id, SUCCESS_COOLDOWN_TICKS);
          tackled = true;
          ballReleasedBy = holder.id;
        } else {
          cooldownOverrides.set(tackler.id, BEATEN_COOLDOWN_TICKS);
          stumbled.add(tackler.id);
          note(tackler.id, 'beaten');
        }
      }

      if (!tackled) {
        const decision = decideHolder(holder, ball, prev.players, rng, match);
        if (decision && setPiece === 'corner') {
          endCornerPhase();
          teams[holder.teamId].cornerAt = tick;
        }
        if (decision?.type === 'safetyClear') {
          // Guard: sapuan aman hanya di sepertiga sendiri, ditekan, tanpa opsi aman.
          if (!canSafetyClear(holder, ball, decision.pressured, false)) throw new Error(`sapuan aman tidak sah oleh ${holder.id}`);
          stats.clearances[holder.teamId] += 1;
          ball = releaseBall(ball, holder, clearVelocity(holder, ball, rng, blunderScale(holder, decision.context)), {});
          ballReleasedBy = holder.id;
        } else if (decision?.type === 'clear') {
          // Guard: sapuan panik hanya boleh terjadi bila semua syaratnya terpenuhi.
          if (!canPanicClear(holder, ball, match)) throw new Error(`sapuan panik tidak sah oleh ${holder.id}`);
          stats.clearances[holder.teamId] += 1;
          flags.push([holder.id, 'panicClear']);
          ball = releaseBall(ball, holder, clearVelocity(holder, ball, rng, blunderScale(holder, decision.context)), {});
          ballReleasedBy = holder.id;
        } else if (decision?.type === 'shoot') {
          // "Tepat sasaran" dihitung saat tembakan berakhir (gol atau diselamatkan
          // kiper), sesuai definisi statistik sepak bola; tembakan terblok tidak termasuk.
          const bigChance = decision.shot.distance <= BIG_CHANCE_DISTANCE;
          const spread =
            blunder(holder, 'shotSpread') * blunderScale(holder, { ...decision.context, bigChance }) * rangeSpreadScale(decision.shot.distance);
          const velocity = shotVelocity(ball, decision.shot.aim, holder.attacksRight, rng, spread, decision.shot.speed);
          stats.shots[holder.teamId].total += 1;
          note(holder.id, 'shot');
          const long = !inOpponentBox(ball, holder.attacksRight);
          if (long) stats.longShots[holder.teamId].shots += 1;
          ball = releaseBall(ball, holder, velocity, { shotTeamId: holder.teamId, shotKind: long ? 'long' : 'foot', fromCorner: cornerShot(holder.teamId) });
          ballReleasedBy = holder.id;
          // Pandangan kiper terhalang: kiper bereaksi lebih lambat dari biasanya.
          if (decision.shot.screened) {
            const keeper = prev.players.find((p) => p.role === 'GK' && p.teamId !== holder.teamId);
            if (keeper) screenedKeeperId = keeper.id;
          }
        } else if (decision?.type === 'penalty') {
          if (ball.setPieceKind !== 'penalty') throw new Error(`penalti tanpa bola mati penalti oleh ${holder.id}`);
          const shot = penaltyShot(ball, holder, rng, blunderScale(holder, { ...decision.context, bigChance: true }));
          stats.shots[holder.teamId].total += 1;
          note(holder.id, 'shot');
          ball = releaseBall(ball, holder, { vx: shot.velocity.vx, vy: shot.velocity.vy }, { shotTeamId: holder.teamId, shotKind: 'penalty', fromCorner: cornerShot(holder.teamId) });
          ballReleasedBy = holder.id;
          const keeper = prev.players.find((p) => p.role === 'GK' && p.teamId !== holder.teamId);
          if (keeper) dives.set(keeper.id, keeperDive(keeper, shot.side, rng));
        } else if (decision?.type === 'freeKickShot') {
          // Tendangan bebas langsung: dilambungkan melewati pagar betis, turun di bawah mistar.
          if (ball.setPieceKind !== 'freeKick') throw new Error(`tendangan bebas tanpa bola mati oleh ${holder.id}`);
          const keeper = prev.players.find((p) => p.role === 'GK' && p.teamId !== holder.teamId) ?? null;
          const v = freeKickShotVelocity(ball, holder, keeper, rng, blunderScale(holder, { ...decision.context, bigChance: false }));
          stats.shots[holder.teamId].total += 1;
          note(holder.id, 'shot');
          stats.freeKicks[holder.teamId].shots += 1;
          ball = releaseBall(ball, holder, { vx: v.vx, vy: v.vy }, { vz: v.vz, shotTeamId: holder.teamId, shotKind: 'freeKick', fromCorner: cornerShot(holder.teamId) });
          ballReleasedBy = holder.id;
        } else if (decision?.type === 'cross') {
          // Guard: umpan silang hanya dari zona sayap dekat garis gawang lawan, atau dari tendangan bebas.
          if (!inCrossZone(ball, holder.attacksRight) && !(decision.freeKick && ball.setPieceKind === 'freeKick')) {
            throw new Error(`umpan silang di luar zona oleh ${holder.id}`);
          }
          stats.crosses[holder.teamId].attempted += 1;
          const scale = blunderScale(holder, decision.context);
          const low = setPiece === null && shouldLowCross(ball, decision.aim, holder, rng);
          const v = low
            ? passVelocity(ball, { target: decision.aim, speed: passSpeedForDistance(distance(ball, decision.aim), LOW_CROSS.arrival) }, holder, rng, scale)
            : crossVelocity(ball, decision.aim, holder, rng, scale);
          ball = releaseBall(ball, holder, { vx: v.vx, vy: v.vy }, { vz: low ? 0 : v.vz, crossTeamId: holder.teamId });
          ballReleasedBy = holder.id;
        } else if (decision?.type === 'switch') {
          if (holder.role === 'GK') throw new Error(`umpan pindah sisi oleh kiper ${holder.id}`);
          stats.switches[holder.teamId].attempted += 1;
          const v = overTopVelocity(ball, decision.aim, holder, rng, blunderScale(holder, decision.context), SWITCH.arrivalHeight);
          ball = releaseBall(ball, holder, { vx: v.vx, vy: v.vy }, { vz: v.vz, crossTeamId: holder.teamId, switchPlay: true });
          ballReleasedBy = holder.id;
        } else if (decision?.type === 'longBall') {
          if (forwardOf(ball, holder.attacksRight) > LONG_BALL.ownThird) throw new Error(`bola panjang di luar sepertiga sendiri oleh ${holder.id}`);
          stats.longBalls[holder.teamId].attempted += 1;
          const v = overTopVelocity(ball, decision.aim, holder, rng, blunderScale(holder, decision.context), CROSS.arrivalHeight);
          ball = releaseBall(ball, holder, { vx: v.vx, vy: v.vy }, { vz: v.vz, crossTeamId: holder.teamId, longBall: true });
          ballReleasedBy = holder.id;
        } else if (decision?.type === 'overTop') {
          if (holder.role === 'GK') throw new Error(`bola lambung ke belakang oleh kiper ${holder.id}`);
          stats.overTop[holder.teamId].attempted += 1;
          const v = overTopVelocity(ball, decision.aim, holder, rng, blunderScale(holder, decision.context));
          ball = releaseBall(ball, holder, { vx: v.vx, vy: v.vy }, { vz: v.vz, crossTeamId: holder.teamId, overTop: true });
          ballReleasedBy = holder.id;
        } else if (decision?.type === 'scriptCross') {
          stats.crosses[holder.teamId].attempted += 1;
          const v = overTopVelocity(ball, decision.aim, holder, rng, blunderScale(holder, decision.context), CROSS.arrivalHeight);
          ball = releaseBall(ball, holder, { vx: v.vx, vy: v.vy }, { vz: v.vz, crossTeamId: holder.teamId });
          ballReleasedBy = holder.id;
        } else if (decision?.type === 'pass') {
          if (ball.setPieceKind === 'throwIn' && !(decision.throwIn && decision.option.speed <= THROW_IN.maxSpeed + 1e-9)) {
            throw new Error(`lemparan ke dalam bukan lemparan tangan oleh ${holder.id}`);
          }
          stats.passes[holder.teamId].attempted += 1;
          const g = match.groupOf?.[holder.teamId];
          if (g) {
            const gs = stats.groups[holder.teamId];
            const rid = decision.option.receiver.id;
            gs.passes += 1;
            if (g.memberIds.includes(rid)) {
              gs.toMember += 1;
              if (ball.previousOwnerId && ball.previousOwnerId !== rid && ball.previousOwnerId !== holder.id && g.memberIds.includes(ball.previousOwnerId)) gs.thirdMan += 1;
            }
          }
          ball = releaseBall(ball, holder, passVelocity(ball, decision.option, holder, rng, blunderScale(holder, decision.context)), {
            passTargetId: decision.option.receiver.id,
            passTeamId: holder.teamId,
          });
          ballReleasedBy = holder.id;
        }
        // Strategi detil: perintah skrip sudah dijalankan (atau dibatalkan).
        const run = teams[holder.teamId].script;
        if (run && decision?.type === 'scriptAbort') {
          match.bumpScript(holder.teamId, run.id, 'aborted');
          teams[holder.teamId].scriptCooldowns = { ...(teams[holder.teamId].scriptCooldowns ?? {}), [run.id]: tick + SCRIPT.cooldownTicks };
          teams[holder.teamId].script = null;
        } else if (run && decision?.script) {
          const lastPass = decision.script === 'oper' ? { to: decision.option.receiver.id, released: true, received: false } : decision.script === 'umpanSilang' ? { to: null, released: true, received: false } : run.lastPass;
          if (decision.script === 'tembak') match.bumpScript(holder.teamId, run.id, 'shots');
          teams[holder.teamId].script = { ...run, order: null, lastPass, stepTick: tick };
        }
        // Offside dinilai saat bola dimainkan: tandai rekan yang offside / akan dibenderai.
        if (ballReleasedBy === holder.id) {
          ball = markPlay(ball, holder, prev.players, OFFSIDE_EXEMPT.includes(setPiece), prev.officials);
        }
      }
    }

    // Garis offside untuk setiap tim (dari sudut pandang tim itu sebagai penyerang).
    const offsideLines = Object.fromEntries(
      teamIds.map((id) => [id, offsideLine(prev.players.filter((p) => p.teamId !== id), teams[id].attacksRight)]),
    );

    // 2. Siapa yang menjemput/menekan bola di tiap tim.
    const owner = ball.ownerId !== null ? byId.get(ball.ownerId) : null;
    const roleTargets = new Map();
    for (const id of teamIds) {
      const team = teams[id];
      const own = prev.players.filter((p) => p.teamId === id);
      let pick = null;

      if (owner) {
        // Kiper memegang bola di kotaknya: lawan tidak menekan, cukup jaga bentuk.
        const keeperHolding = isKeeperHandling(owner, ball);
        // Tendangan bebas yang sedang disiapkan: lawan tidak menekan eksekutor.
        const freeKickSetup =
          ball.setPieceKind === 'freeKick' || ball.setPieceKind === 'penalty';
        // Mentalitas bertahan: tidak menekan tinggi, biarkan lawan memegang bola di separuhnya.
        if (owner.teamId !== id && !keeperHolding && !freeKickSetup) {
          // A low press still challenges an opponent who enters an occupied zone;
          // it does not send a player across the pitch to chase outside that zone.
          const permitted = pressAllowedAt(styles[id], owner, team.attacksRight);
          const nearby = styles[id].pressZone < 1 ? own.filter(p => p.role !== 'GK' && distance(p, owner) <= 5) : [];
          if (permitted || nearby.length) pick = pickPresser(permitted ? own : nearby, owner, team.attacksRight, team.chaserId);
        }
      } else if (ball.restartTeamId !== null && ball.restartTeamId !== id) {
        pick = null; // bola mati milik lawan: tunggu
      } else if (ball.passTeamId === id) {
        const receiver = byId.get(ball.passTargetId);
        pick = pickChaser([receiver], ball, team.attacksRight, receiver.id) ?? {
          player: receiver,
          point: clampToPitch(ball),
        };
      } else {
        pick = pickChaser(own, ball, team.attacksRight, team.chaserId);
        // Blok rendah/sedang tidak mengejar umpan lawan jauh di luar zona tekanan.
        // Pemain yang sudah dekat dengan lintasan tetap boleh memotong bola.
        if (pick && ball.passTeamId !== null && ball.passTeamId !== id &&
            !pressAllowedAt(styles[id], pick.point, team.attacksRight) &&
            distance(pick.player, pick.point) > 3) pick = null;
      }

      team.chaserId = pick ? pick.player.id : null;
      if (pick) roleTargets.set(pick.player.id, pick.point);

      // Penutup tembakan (opsi B): bola lawan dekat gawang sendiri & tidak kalah jumlah.
      const keeperHoldingNow = owner ? isKeeperHandling(owner, ball) : false;
      const cover =
        owner && owner.teamId !== id && !keeperHoldingNow && ball.setPieceKind === null
          ? pickCover(own, owner, team.attacksRight, {
              range: styles[id].coverRange,
              chaserId: team.chaserId,
              previousId: team.coverId,
              attackers: prev.players.filter((p) => p.teamId === owner.teamId),
            })
          : null;
      team.coverId = cover ? cover.player.id : null;
      if (cover) roleTargets.set(cover.player.id, cover.point);

      // Counter-press (31 Okt): baru kehilangan bola → 2 pemain terdekat (selain penekan & penutup)
      // ikut menutup pemegang bola dari sisi masing-masing.
      team.counterIds = [];
      if (owner && owner.teamId !== id && styles[id].counterPress && !isKeeperHandling(owner, ball) && ball.setPieceKind === null) {
        const helpers = own
          .filter((p) => p.role !== 'GK' && p.id !== team.chaserId && p.id !== team.coverId && distance(p, owner) <= TRANSITION.counterRadius)
          .sort((a, b) => distance(a, owner) - distance(b, owner) || a.id.localeCompare(b.id))
          .slice(0, TRANSITION.counterPressers);
        for (const h of helpers) {
          const d = distance(h, owner) || 1;
          const gap = Math.min(2.5, d);
          roleTargets.set(h.id, clampToPitch({ x: owner.x + ((h.x - owner.x) / d) * gap, y: owner.y + ((h.y - owner.y) / d) * gap }));
          team.counterIds.push(h.id);
        }
      }

      if (updateRunner(team, owner, ball, prev.players, offsideLines[id], runCooldowns) === id) runStartedBy.add(id);
    }

    // 3. Tugas, target, lalu gerak.
    const possessingTeamId = owner
      ? owner.teamId
      : (ball.passTeamId ?? ball.shotTeamId ?? ball.crossTeamId ?? ball.restartTeamId ?? null);

    // Serbuan kotak: umpan silang sedang/akan datang (pemegang di zona sayap,
    // sepak pojok, atau bola silang di udara). Paling banyak BOX_RUN_COUNT penyerang.
    let boxRuns = new Map();
    let boxDefense = new Map();
    const crossingTeamId =
      ball.crossTeamId ??
      (owner && owner.role !== 'GK' && inCrossZone(ball, teams[owner.teamId].attacksRight) ? owner.teamId : null) ??
      (ball.restartTeamId !== null && atCornerSpot(ball, teams[ball.restartTeamId].attacksRight) ? ball.restartTeamId : null) ??
      // Tendangan bebas dekat kotak: penyerang ikut menyerbu kotak.
      (freeKickNearGoal(ball, owner, teams) ? (owner?.teamId ?? ball.restartTeamId) : null);
    if (crossingTeamId !== null) {
      const excluded = new Set([ball.ownerId, teams[crossingTeamId].chaserId, teams[crossingTeamId].runnerId]);
      const atCorner = atCornerSpot(ball, teams[crossingTeamId].attacksRight) && (ball.restartKind === 'corner' || ball.heldTicks < CORNER_HOLD_TICKS + 5);
      boxRuns = assignBoxRuns(
        prev.players,
        crossingTeamId,
        ball,
        teams[crossingTeamId].attacksRight,
        excluded,
        atCorner ? teams[crossingTeamId].tactics.corner : 'campur',
      );
      const defId = teamIds.find((id) => id !== crossingTeamId);
      if (defId) {
        const busy = new Set([teams[defId].chaserId, teams[defId].coverId, ...(teams[defId].counterIds ?? [])].filter(Boolean));
        boxDefense = boxDefenseTargets(prev.players, defId, ball, teams[defId].attacksRight, busy);
      }
    }

    // Tendangan bebas sedang disiapkan: tim bertahan memasang pagar betis & mundur ≥ 9,15 m.
    const freeKickTeamId =
      ball.restartKind === 'freeKick'
        ? ball.restartTeamId
        : owner && ball.setPieceKind === 'freeKick' && ball.heldTicks < FREE_KICK.holdTicks
          ? owner.teamId
          : null;
    const wall =
      freeKickTeamId !== null
        ? freeKickDefence(ball, prev.players.filter((p) => p.teamId !== freeKickTeamId), teams[freeKickTeamId].attacksRight)
        : new Map();

    // Tim yang bertahan membagi penjagaan lawan (tidak termasuk pemegang bola,
    // yang sudah diurus penekan).
    const marksByTeam = new Map();
    if (possessingTeamId !== null) {
      for (const id of teamIds) {
        if (id === possessingTeamId) continue;
        const defenders = prev.players.filter(
          (p) => p.teamId === id && p.id !== teams[id].chaserId && p.id !== teams[id].coverId && !teams[id].counterIds.includes(p.id),
        );
        const attackers = prev.players.filter((p) => p.teamId === possessingTeamId && p.id !== ball.ownerId);
        // Tempel lawan (layer tanpa bola): pasangan lengket disimpan di team.manMarks.
        const markingMap = teams[id].activeTactics?.marking ?? {};
        const manMarkers = new Set(Object.keys(markingMap).filter((pid) => markingMap[pid] === 'tempel'));
        const stickyOut = {};
        marksByTeam.set(
          id,
          assignMarks(defenders, attackers, teams[id].attacksRight, { manMarkers, sticky: teams[id].manMarks ?? {}, ownerId: ball.ownerId, stickyOut }),
        );
        // Penjaga yang tick ini sedang mengejar/menekan bola tidak dihitung ulang: ingatannya disimpan
        // (2 Nov: dulu terhapus, lalu ia memilih lawan terdekat yang baru setelah selesai mengejar).
        const kept = {};
        for (const [d, at] of Object.entries(teams[id].manMarks ?? {})) if (manMarkers.has(d)) kept[d] = at;
        teams[id].manMarks = { ...kept, ...stickyOut };
      }
    }

    const players = prev.players.map((player, index) => {
      const team = teams[player.teamId];
      let task = 'shape';
      let target = player.target;
      let moveOptions = {};

      if (ball.ownerId === player.id) {
        task = 'hold';
        const presserId = teamIds
          .map((id) => teams[id].chaserId)
          .find((id) => id && byId.get(id).teamId !== player.teamId);
        const presser = presserId ? byId.get(presserId) : null;
        const pressing = presser && distance(presser, player) < PRESSURE_RADIUS * 2 ? presser : null;
        const opponentsOfHolder = prev.players.filter((p) => p.teamId !== player.teamId);
        const laneBlocker = shotLaneBlocker(ball, opponentsOfHolder, team.attacksRight);
        const scriptOrder = team.script?.order;
        if (ball.setPieceKind === 'corner' || ball.setPieceKind === 'freeKick') {
          target = { x: player.x, y: player.y };
        } else if (scriptOrder?.type === 'giring') {
          target = scriptOrder.pitchPoint;
          moveOptions = { speedScale: DRIBBLE_SPEED_SCALE };
        } else if (isBreakaway(player, opponentsOfHolder, team.attacksRight)) {
          // Satu lawan satu: lari secepatnya ke arah gawang.
          const goalX = team.attacksRight ? PITCH.length - BREAKAWAY_AIM_DEPTH : BREAKAWAY_AIM_DEPTH;
          target = { x: goalX, y: PITCH.width / 2 };
          moveOptions = { speedScale: BREAKAWAY_SPEED_SCALE };
        } else {
          target = dribbleTarget(player, team.attacksRight, pressing, laneBlocker);
          moveOptions = { speedScale: DRIBBLE_SPEED_SCALE };
        }
      } else if (team.runnerId === player.id) {
        task = 'run';
        target = team.runTarget;
        moveOptions = { urgent: true };
      } else if (team.counterIds?.includes(player.id)) {
        task = 'counter';
        target = roleTargets.get(player.id);
        moveOptions = { urgent: true };
      } else if (team.coverId === player.id) {
        task = 'cover';
        target = roleTargets.get(player.id);
        moveOptions = { urgent: true };
      } else if (team.chaserId === player.id) {
        if (owner) task = 'press';
        else task = ball.passTargetId === player.id ? 'receive' : 'chase';
        target = roleTargets.get(player.id);
        moveOptions = { urgent: true };
      } else if (team.script?.runs?.[player.id]) {
        // Strategi detil: lari ke titik skema (kalah dari tugas mendesak di atas: memegang/mengejar bola).
        task = 'skema';
        target = team.script.runs[player.id];
        moveOptions = { urgent: true };
      } else {
        // Lapisan keputusan untuk bentuk tim: bergiliran tiap beberapa tick,
        // atau langsung kalau pemain baru saja selesai mengurus bola.
        const isDecisionTick = (tick + index) % DECISION_INTERVAL_TICKS === 0;
        if (isDecisionTick || player.task !== 'shape') {
          let phase = 'neutral';
          if (possessingTeamId !== null) phase = possessingTeamId === player.teamId ? 'attack' : 'defend';
          // Dua bentuk (31 Okt): jangkar tanpa bola & dengan bola, dicampur menurut shapeBlend tim.
          const style = styles[player.teamId];
          // Slot efektif: posisi pribadi (layer taktik) > instruksi jalur > formasi.
          // + detail 8 zona: campuran halus menurut posisi bola (bingkai tim ini).
          const weights = zoneWeights(toTeamFrame(ball, team.attacksRight));
          const outSlot = player.role === 'GK' ? (player.slotOut ?? player.slot) : zonedSlot(player, team.activeTactics, 'out', weights);
          const inSlot = player.role === 'GK' ? (player.slotIn ?? player.slot) : zonedSlot(player, team.activeTactics, 'in', weights);
          const outA = computeAnchor({ ...player, slot: outSlot }, ball, team.attacksRight, phase, style);
          const inA = computeAnchor({ ...player, slot: inSlot }, ball, team.attacksRight, phase, style);
          const b = team.shapeBlend ?? 0;
          target = boxRuns.get(player.id) ?? boxDefense.get(player.id) ?? { x: outA.x + (inA.x - outA.x) * b, y: outA.y + (inA.y - outA.y) * b };
          if (phase === 'defend') {
            const mark = marksByTeam.get(player.teamId)?.get(player.id);
            const holdLine =
              BACK_LINE_ROLES.includes(player.role) && mark && !mark.man && !insideOwnPenaltyArea(mark.point, team.attacksRight);
            target = blendTowardMark(target, mark, { lateralOnly: holdLine });
          }
          if (freeKickTeamId !== null && player.teamId !== freeKickTeamId && player.role !== 'GK') {
            target = wall.get(player.id) ?? pushAway(target, ball, FREE_KICK.distance + 0.5);
          }
          // Penyerang tidak menunggu di posisi offside.
          if (phase === 'attack') {
            const line = offsideLines[player.teamId];
            const margin = onsideMarginFor(player);
            // Di bahu bek hanya saat bola sudah dekat gawang lawan; saat membangun serangan, striker ikut turun.
            const ballNearGoal = forwardOf(ball, team.attacksRight) >= PITCH.length - SHOULDER_BALL_RANGE;
            if (ballNearGoal && SHOULDER_ROLES.includes(player.role) && !boxRuns.has(player.id)) {
              target = toShoulder(target, line, team.attacksRight, margin);
            }
            target = clampOnside(target, ball, line, team.attacksRight, margin);
          }
        }
      }

      // Waktu reaksi (stat Antisipasi): selama masih "telat membaca", pemain
      // tetap berlari ke target lamanya walau tugasnya sudah berubah.
      if (player.reactionDelay > 0 && task !== 'hold' && player.id !== ball.passTargetId) target = player.target;
      const dive = dives.get(player.id);
      if (dive) target = dive.target;

      // Kurang paham taktik: titik bentuk tim melenceng (berganti tiap ±10 dtk).
      if (task === 'shape' && player.role !== 'GK' && gap(player.teamId) > 0) target = driftTarget(target, player.id, tick, gap(player.teamId));
      target = clampToPitch(target);
      const moveTarget = task === 'shape' ? applySeparation(target, player, prev.players) : target;
      // Penekan yang gagal menekel kehilangan momentum.
      const base = stumbled.has(player.id)
        ? { ...player, vx: 0, vy: 0 }
        : dive
          ? { ...player, vx: dive.vx, vy: dive.vy }
          : player;
      const moveContext = conditionContext(player, prev.players, match);
      const body = stepBody({ ...base, profile: effectiveProfile(player, moveContext) }, moveTarget, DT, moveOptions);
      // Mentalitas memengaruhi seberapa banyak tim berlari (menyerang = lebih cepat lelah).
      const drained = drainEnergy(player, Math.hypot(body.vx, body.vy), DT);
      const drainScale = styles[player.teamId].energyDrain;
      const energy = Math.max(0, Math.min(1, player.condition.energy - (player.condition.energy - drained) * drainScale));
      const condition = driftConfidence({ ...player.condition, energy }, DT);
      const tackleCooldown = cooldownOverrides.get(player.id) ?? Math.max(0, player.tackleCooldown - 1);
      let reactionDelay = player.id === ball.passTargetId ? 0 : Math.max(0, player.reactionDelay - 1);
      // Bola baru saja dilepas: semua orang kecuali pelepas dan penerima yang dituju harus bereaksi.
      if (ballReleasedBy !== null && player.id !== ballReleasedBy && player.id !== ball.passTargetId) {
        reactionDelay = reactionTicks(player);
        if (player.id === screenedKeeperId) reactionDelay += Math.round(SCREEN.delay * TICK_RATE);
        if (dive) reactionDelay = PENALTY.commitTicks; // terkunci pada arah lompatannya
      }
      // Lari tanpa bola tidak langsung terbaca oleh lawan (stat Antisipasi).
      for (const teamId of runStartedBy) {
        if (player.teamId !== teamId) reactionDelay = Math.max(reactionDelay, reactionTicks(player));
      }
      const runCooldown = runCooldowns.get(player.id) ?? Math.max(0, player.runCooldown - 1);
      const discipline = calmDown(disciplineOf(player), DT);
      return { ...player, ...body, target, task, tackleCooldown, reactionDelay, runCooldown, condition, discipline };
    });

    // Bola terlepas di tahap 4 (tepisan, sentuhan buruk): reaksi berlaku mulai tick berikutnya.
    const startReactions = (releaserId) => {
      for (let i = 0; i < players.length; i += 1) {
        if (players[i].id !== releaserId) players[i] = { ...players[i], reactionDelay: reactionTicks(players[i]) };
      }
    };

    // Gol: tim yang menyerang ke garis itu mencetak angka.
    const scoreGoal = (crossing) => {
      endCornerPhase();
      const scoringTeamId = teamIds.find((id) => teams[id].attacksRight === (crossing.lineX === PITCH.length));
      const concedingTeamId = teamIds.find((id) => id !== scoringTeamId);
      stats.goals[scoringTeamId] += 1;
      if (ball.kickerId && ball.lastTouchTeamId === scoringTeamId) note(ball.kickerId, 'goal');
      const concedingKeeper = players.find((p) => p.teamId !== scoringTeamId && p.role === 'GK');
      if (concedingKeeper) note(concedingKeeper.id, 'conceded');
      if (ball.shotTeamId === scoringTeamId) stats.shots[scoringTeamId].onTarget += 1;
      const header = ball.shotTeamId === scoringTeamId && ball.shotKind === 'header';
      if (header) stats.headers[scoringTeamId].goals += 1;
      const longShot = ball.shotTeamId === scoringTeamId && ball.shotKind === 'long';
      if (longShot) stats.longShots[scoringTeamId].goals += 1;
      const freeKick = ball.shotTeamId === scoringTeamId && ball.shotKind === 'freeKick';
      if (freeKick) stats.freeKicks[scoringTeamId].goals += 1;
      if (ball.shotTeamId === scoringTeamId && ball.fromCorner) stats.corners[scoringTeamId].goals += 1;
      const penalty = ball.shotTeamId === scoringTeamId && ball.shotKind === 'penalty';
      if (penalty) stats.penalties[scoringTeamId].scored += 1;
      // Kebobolan memanaskan emosi tim (× Temperamen).
      for (let i = 0; i < players.length; i += 1) {
        const p = players[i];
        if (p.teamId === concedingTeamId) players[i] = { ...p, discipline: raiseAgitation(p.discipline, p.skills, AGITATION.conceded) };
      }
      lastGoal = {
        teamId: scoringTeamId,
        scorerId: ball.kickerId,
        ownGoal: ball.lastTouchTeamId !== scoringTeamId,
        header,
        longShot,
        freeKick,
        penalty,
        tick,
      };
      ball = createInitialBall(concedingTeamId);
      pause = kickoffPause('goal');
      for (let i = 0; i < players.length; i += 1) {
        if (players[i].task !== 'shape') players[i] = { ...players[i], task: 'shape' };
      }
      for (const id of teamIds) Object.assign(teams[id], emptyTeamRoles());
    };

    // Pemain menguasai bola: tugas semua pemain menyesuaikan di tick yang sama.
    const takeControl = (controller, at = null) => {
      endCornerPhase(controller.teamId);
      ball = gainControl(at ? { ...ball, ...at } : ball, controller, stats, rng, note, tempoOf(controller));
      for (let i = 0; i < players.length; i += 1) {
        const p = players[i];
        if (p.id === controller.id) players[i] = { ...p, task: 'hold' };
        else if (p.task !== 'shape' && p.task !== 'run') players[i] = { ...p, task: 'shape' };
      }
      for (const id of teamIds) teams[id].chaserId = null;
    };

    // Pemenang duel udara memakai bolanya: kiper tangkap/tinju, sundulan ke gawang,
    // sapuan di separuh sendiri, atau sundulan pendek ke depan.
    const winAerial = (winner) => {
      const w = winner.player;
      endCornerPhase(w.teamId);
      const contact = clampToPitch(winner.point);
      stats.aerialsWon[w.teamId] += 1;
      if (ball.crossTeamId === w.teamId) stats[ball.overTop ? 'overTop' : ball.switchPlay ? 'switches' : ball.longBall ? 'longBalls' : 'crosses'][w.teamId].won += 1;

      if (w.role === 'GK' && insideOwnPenaltyArea(contact, w.attacksRight)) {
        if (rng.chance(keeperCatchChance(w))) {
          takeControl(w, contact);
        } else {
          const v = headerClearVelocity(w, rng); // ditinju menjauh
          ball = releaseBall({ ...ball, ...contact }, w, v, { vz: v.vz });
          startReactions(w.id);
        }
        return;
      }
      if (inHeaderShotRange(contact, w.attacksRight)) {
        const keeper = players.find((p) => p.role === 'GK' && p.teamId !== w.teamId) ?? null;
        const scale = blunderScale(w, conditionContext(w, players, match, { bigChance: true }));
        const v = headerShotVelocity(contact, w.attacksRight, keeper, rng, scale, w);
        stats.shots[w.teamId].total += 1;
        note(w.id, 'shot');
        stats.headers[w.teamId].shots += 1;
        ball = releaseBall({ ...ball, ...contact }, w, { vx: v.vx, vy: v.vy }, { shotTeamId: w.teamId, shotKind: 'header', fromCorner: cornerShot(w.teamId) });
      } else if (forwardOf(contact, w.attacksRight) < PITCH.length / 2) {
        const nearOwnLine = (w.attacksRight ? contact.x : PITCH.length - contact.x) <= 14;
        const v = headerClearVelocity(w, rng, nearOwnLine);
        ball = releaseBall({ ...ball, ...contact }, w, v, { vz: v.vz });
      } else {
        const v = headerKnockVelocity(w, rng);
        ball = releaseBall({ ...ball, ...contact }, w, v, {});
      }
      startReactions(w.id);
    };

    // Offside dibenderai hakim garis: tendangan bebas untuk lawan di posisi pelanggar.
    const callOffside = (offender) => {
      endCornerPhase();
      const defendingTeamId = teamIds.find((id) => id !== offender.teamId);
      stats.offsides[offender.teamId] += 1;
      if (!ball.offsideTrueIds.includes(offender.id)) stats.offsideWrong[offender.teamId] += 1;
      note(offender.id, 'offside');
      ball = {
        ...ball,
        ...clampToPitch(offender, 0.5),
        vx: 0,
        vy: 0,
        ownerId: null,
        heldTicks: 0,
        holdTarget: 0,
        kickerId: null,
        kickCooldown: 0,
        passTargetId: null,
        passTeamId: null,
        shotTeamId: null,
        offsideFlagIds: [],
        offsideTrueIds: [],
        offsideTeamId: null,
        lastTouchTeamId: offender.teamId,
        restartTeamId: defendingTeamId,
        restartKind: 'freeKick',
        setPieceKind: null,
        z: 0,
        vz: 0,
        crossTeamId: null,
        overTop: false,
        switchPlay: false,
        longBall: false,
    longBall: false,
        shotKind: null,
      };
      for (let i = 0; i < players.length; i += 1) {
        if (players[i].task !== 'shape' && players[i].task !== 'run') players[i] = { ...players[i], task: 'shape' };
      }
      for (const id of teamIds) teams[id].chaserId = null;
      whistle = { tick, kind: 'offside', teamId: offender.teamId, playerId: offender.id };
      // Jeda singkat: protes boleh (tanpa kartu), lalu tendangan bebas untuk tim bertahan.
      const result = resolveIncident(rng, {
        kind: 'offside',
        offender,
        fouled: null,
        card: null,
        hard: false,
        penalty: false,
        spot: { x: offender.x, y: offender.y },
        referee: prev.officials.referee,
        players,
      });
      for (const id of result.protesters) stats.protests[offender.teamId] += 1;
      const taker = players
        .filter((p) => p.teamId === defendingTeamId && p.role !== 'GK')
        .sort((a, b) => distance(a, ball) - distance(b, ball) || a.id.localeCompare(b.id))[0];
      pause = setPiecePause('foul', FOUL_STOP.waitTicks, {
        kind: 'offside',
        offenderId: offender.id,
        fouledId: null,
        card: null,
        penalty: false,
        spot: { x: offender.x, y: offender.y },
        protesters: result.protesters,
        arguers: result.arguers,
        dissent: [],
        scuffle: null,
        cards: [],
        ticks: Math.min(INCIDENT.maxHoldTicks, INCIDENT.baseTicks + (result.protesters.length ? INCIDENT.protestTicks : 0)),
        takerId: taker?.id ?? null,
      });
    };
    // Pemain yang sebenarnya offside ikut bermain, tetapi hakim garis tidak mengangkat bendera.
    const noteMissedOffside = (player) => {
      if (ball.offsideTrueIds.includes(player.id) && !ball.offsideFlagIds.includes(player.id)) {
        stats.offsideMissed[player.teamId] += 1;
      }
    };
    // Bola keluar: jeda singkat (jam berhenti) — eksekutor berjalan ke bola, yang lain mengambil posisi.
    const startRestart = (outPoint = null) => {
      const kind = ball.restartKind;
      endCornerPhase();
      // Asal bola untuk tampilan (31 Okt: bola tidak "pindah gaib"): titik keluar, dan apakah ada
      // pemain ≤ 5 m yang memungutnya (kalau tidak, ball boy terdekat melempar bola ke titik eksekusi).
      if (outPoint) {
        const near = players.some((p) => Math.hypot(p.x - outPoint.x, p.y - outPoint.y) <= BALL_PICKUP_RADIUS);
        ball = { ...ball, outFrom: { x: outPoint.x, y: outPoint.y, carried: near && kind !== 'goalKick' } };
      }
      if (kind === 'corner') {
        stats.corners[ball.restartTeamId].taken += 1;
      }
      const taker =
        kind === 'goalKick'
          ? players.find((p) => p.teamId === ball.restartTeamId && p.role === 'GK')
          : players
              .filter((p) => p.teamId === ball.restartTeamId && p.role !== 'GK')
              .sort((a, b) => distance(a, ball) - distance(b, ball) || a.id.localeCompare(b.id))[0];
      pause = setPiecePause('restart', RESTART_PAUSE.waitTicks[kind], {
        kind: 'restart',
        restartKind: kind,
        takerId: taker?.id ?? null,
        offenderId: null,
        fouledId: null,
        card: null,
        penalty: false,
        spot: { x: ball.x, y: ball.y },
        protesters: [],
        arguers: [],
        dissent: [],
        scuffle: null,
        cards: [],
        ticks: 0,
      });
    };

    // Tepisan kiper dan blok bek bukan "memainkan bola": penanda offside tetap berlaku.
    const keepOffside = () => ({
      offsideFlagIds: ball.offsideFlagIds,
      offsideTrueIds: ball.offsideTrueIds,
      offsideTeamId: ball.offsideTeamId,
    });

    // 4. Bola.
    if (pause.pauseTicks > 0) {
      // Penalti baru ditiup di tick ini: bola tetap mati di titik penalti.
    } else if (ball.ownerId !== null) {
      const holder = players.find((p) => p.id === ball.ownerId);
      if (ball.setPieceKind === 'freeKick') ball = { ...ball, vx: 0, vy: 0 };
      else ball = { ...ball, ...ballAtFeet(holder), vx: holder.vx, vy: holder.vy };
    } else if (ball.restartTeamId === null && isAirborne(ball)) {
      // Bola di udara: hanya kepala (atau tangan kiper) yang menjangkau; jatuh rendah = kaki.
      const from = { x: ball.x, y: ball.y };
      const flight = airStep(ball, DT);
      const cooldown = Math.max(0, ball.kickCooldown - 1);
      const freeKickShot = ball.shotKind === 'freeKick';
      // Pagar betis bisa memblokir lintasan nyata, bukan otomatis dilewati bola.
      const canTouch = (p) => !(p.id === ball.kickerId && ball.kickCooldown > 0);
      const candidates = aerialCandidates(ball, flight, DT, players, canTouch);
      const crossing = firstBoundaryCrossing(from, flight);
      const first = candidates.reduce((best, c) => best === null || c.u < best.u ? c : best, null);
      const firstContact = first?.u ?? Infinity;

      if (crossing && crossing.u < firstContact) {
        if (crossing.kind === 'endline' && isBetweenPosts(crossing.y) && heightAt(ball, DT, crossing.u) <= AERIAL.crossbar) {
          scoreGoal(crossing);
        } else {
          stats.outOfPlay += 1;
          ball = restartFromOut(ball, from, flight, teams, teamIds);
          startRestart(flight);
        }
      } else if (first && freeKickShot && first.player.teamId !== ball.shotTeamId) {
        const keeper = first.player;
        const contact = clampToPitch(first.point);
        if (keeper.role !== 'GK') {
          stats.blocks[keeper.teamId] += 1;
          ball = releaseBall({ ...ball, ...contact }, keeper, deflectVelocity(ball, rng, contact, keeper), keepOffside());
          startReactions(keeper.id);
        } else {
          // Kiper menjangkau tendangan bebas: tangkap atau tepis (seperti tembakan biasa).
          const speed = Math.hypot(ball.vx, ball.vy);
          if (headingBetweenPosts(ball)) stats.shots[ball.shotTeamId].onTarget += 1;
          note(keeper.id, 'save');
          if (rng.chance(catchChance(speed, keeper))) {
            stats.saves[keeper.teamId].caught += 1;
            takeControl(keeper, contact);
          } else {
            stats.saves[keeper.teamId].parried += 1;
            ball = releaseBall({ ...ball, ...contact }, keeper, parryVelocity(keeper, speed, rng, contact.y, contact.x), keepOffside());
            startReactions(keeper.id);
          }
        }
      } else if (candidates.length > 0) {
        // Yang berduel: pemain yang menjangkau bola di saat paling awal (±0,3 langkah).
        const contest = candidates.filter((c) => c.u <= firstContact + 0.3 && (!crossing || c.u <= crossing.u));
        const winner = resolveAerial(contest, rng, (p) => physicalScale(p, conditionContext(p, players, match)));
        if (ball.offsideFlagIds.includes(winner.player.id)) {
          callOffside(winner.player);
        } else {
          noteMissedOffside(winner.player);
          winAerial(winner);
          if (ball.ownerId === null && ball.kickerId === winner.player.id) ball = markPlay(ball, winner.player, players, false, prev.officials);
        }
      } else if (!isInsidePitch(flight.x, flight.y)) {
        stats.outOfPlay += 1;
        ball = restartFromOut(ball, from, flight, teams, teamIds);
          startRestart(flight);
      } else if (flight.z <= AERIAL.footMax) {
        const touch = findController(from, flight, players, canTouch);
        if (touch && ball.offsideFlagIds.includes(touch.player.id)) {
          callOffside(touch.player);
        } else if (
          touch &&
          ball.crossTeamId !== null && !ball.longBall && !ball.switchPlay && !ball.overTop &&
          touch.player.teamId !== ball.crossTeamId &&
          touch.player.role !== 'GK' &&
          (touch.player.attacksRight ? touch.point?.x ?? touch.player.x : PITCH.length - (touch.point?.x ?? touch.player.x)) <= CROSS_BLOCK.ownLine &&
          rng.chance(CROSS_BLOCK.chance)
        ) {
          // Umpan silang diblok bek dekat gawang sendiri: membelok, sering keluar → sepak pojok.
          noteMissedOffside(touch.player);
          const at = clampToPitch(touch.point ?? touch.player);
          ball = releaseBall({ ...ball, ...at }, touch.player, wideDeflection(at, touch.player.attacksRight, Math.hypot(ball.vx, ball.vy) * rng.range(0.65, 0.85), rng), keepOffside());
          startReactions(touch.player.id);
        } else if (touch) {
          noteMissedOffside(touch.player);
          if (ball.crossTeamId === touch.player.teamId) stats[ball.overTop ? 'overTop' : ball.switchPlay ? 'switches' : ball.longBall ? 'longBalls' : 'crosses'][touch.player.teamId].won += 1;
          takeControl(touch.player);
        } else {
          const settled = flight.z === 0 && flight.vz === 0;
          ball = { ...ball, ...flight, kickCooldown: cooldown, crossTeamId: settled ? null : ball.crossTeamId, overTop: settled ? false : ball.overTop, switchPlay: settled ? false : ball.switchPlay, longBall: settled ? false : ball.longBall };
        }
      } else {
        ball = { ...ball, ...flight, kickCooldown: cooldown };
      }
    } else {
      const from = { x: ball.x, y: ball.y };
      const rolled = ball.restartTeamId !== null ? { ...from, vx: 0, vy: 0 } : rollBall(ball, DT);
      const cooldown = Math.max(0, ball.kickCooldown - 1);

      const touch = findController(
        from,
        rolled,
        players,
        (p) =>
          !(p.id === ball.kickerId && ball.kickCooldown > 0) &&
          (ball.restartTeamId === null || p.teamId === ball.restartTeamId),
      );
      const crossing = firstBoundaryCrossing(from, rolled);
      const outFirst = crossing && (!touch || crossing.u < touch.u);
      if (!outFirst && touch) noteMissedOffside(touch.player);

      if (outFirst) {
        if (crossing.kind === 'endline' && isBetweenPosts(crossing.y)) scoreGoal(crossing);
        else {
          stats.outOfPlay += 1;
          ball = restartFromOut(ball, from, rolled, teams, teamIds);
          startRestart(rolled);
        }
      } else if (touch && ball.offsideFlagIds.includes(touch.player.id)) {
        callOffside(touch.player);
      } else if (touch && isShotReachingKeeper(ball, touch.player, from)) {
        // Kiper menjangkau tembakan: tangkap, atau tepis jadi bola muntah.
        const keeper = touch.player;
        const speed = Math.hypot(ball.vx, ball.vy);
        if (headingBetweenPosts(ball)) stats.shots[ball.shotTeamId].onTarget += 1;
        const contact = { x: from.x + (rolled.x - from.x) * touch.u, y: from.y + (rolled.y - from.y) * touch.u };
        if (rng.chance(catchChance(speed, keeper))) {
          stats.saves[keeper.teamId].caught += 1;
          note(keeper.id, 'save');
          endCornerPhase(keeper.teamId);
          ball = gainControl(ball, keeper, stats, rng, note, tempoOf(keeper));
          for (let i = 0; i < players.length; i += 1) {
            const p = players[i];
            if (p.id === keeper.id) players[i] = { ...p, task: 'hold' };
            else if (p.task !== 'shape' && p.task !== 'run') players[i] = { ...p, task: 'shape' };
          }
          for (const id of teamIds) teams[id].chaserId = null;
        } else {
          stats.saves[keeper.teamId].parried += 1;
          note(keeper.id, 'save');
          ball = releaseBall({ ...ball, ...clampToPitch(contact) }, keeper, parryVelocity(keeper, speed, rng, contact.y, contact.x), keepOffside());
          startReactions(keeper.id);
        }
      } else if (
        touch &&
        ball.shotTeamId !== null &&
        touch.player.teamId !== ball.shotTeamId &&
        rng.chance(BLOCK_DEFLECT_CHANCE)
      ) {
        // Tembakan terblok bek: bola memantul liar ke arah datangnya.
        const blocker = touch.player;
        const contact = { x: from.x + (rolled.x - from.x) * touch.u, y: from.y + (rolled.y - from.y) * touch.u };
        stats.blocks[blocker.teamId] += 1;
        ball = releaseBall({ ...ball, ...clampToPitch(contact) }, blocker, deflectVelocity(ball, rng, contact, blocker), keepOffside());
        startReactions(blocker.id);
      } else if (
        touch && ball.crossTeamId !== null && !ball.longBall && !ball.switchPlay && !ball.overTop &&
        touch.player.teamId !== ball.crossTeamId && touch.player.role !== 'GK' &&
        forwardOf(touch.point ?? touch.player, touch.player.attacksRight) <= CROSS_BLOCK.ownLine &&
        rng.chance(CROSS_BLOCK.chance)
      ) {
        const at = clampToPitch(touch.point ?? touch.player);
        ball = releaseBall({ ...ball, ...at }, touch.player,
          wideDeflection(at, touch.player.attacksRight, Math.hypot(ball.vx, ball.vy) * rng.range(0.65, 0.85), rng), keepOffside());
        startReactions(touch.player.id);
      } else if (
        touch &&
        ball.restartTeamId === null &&
        !isKeeperHandling(touch.player, from) &&
        rng.chance(
          heavyTouchChance(
            touch.player,
            Math.hypot(ball.vx, ball.vy),
            blunderScale(touch.player, conditionContext(touch.player, players, match)),
          ),
        )
      ) {
        // Sentuhan pertama terlalu jauh: bola memantul dari kaki dan bisa direbut siapa saja.
        const player = touch.player;
        const contact = { x: from.x + (rolled.x - from.x) * touch.u, y: from.y + (rolled.y - from.y) * touch.u };
        if (ball.lastTouchTeamId !== null && player.teamId !== ball.lastTouchTeamId) stats.turnovers += 1;
        stats.heavyTouches[player.teamId] += 1;
        note(player.id, 'heavyTouch');
        ball = releaseBall({ ...ball, ...clampToPitch(contact) }, player, heavyTouchVelocity(ball, rng), {});
        ball = markPlay(ball, player, players, false, prev.officials);
        startReactions(player.id);
      } else if (touch) {
        if (ball.crossTeamId === touch.player.teamId) stats[ball.overTop ? 'overTop' : ball.switchPlay ? 'switches' : ball.longBall ? 'longBalls' : 'crosses'][touch.player.teamId].won += 1;
        endCornerPhase(touch.player.teamId);
        ball = gainControl(ball, touch.player, stats, rng, note, tempoOf(touch.player));
        // Tugas pemain mengikuti pergantian penguasaan di tick yang sama.
        for (let i = 0; i < players.length; i += 1) {
          const p = players[i];
          if (p.id === touch.player.id) players[i] = { ...p, task: 'hold' };
          else if (p.task !== 'shape' && p.task !== 'run') players[i] = { ...p, task: 'shape' };
        }
        for (const id of teamIds) teams[id].chaserId = null;
      } else if (!isInsidePitch(rolled.x, rolled.y)) {
        stats.outOfPlay += 1;
        ball = restartFromOut(ball, from, rolled, teams, teamIds);
        startRestart(rolled);
      } else {
        ball = { ...ball, ...rolled, kickCooldown: cooldown };
      }
    }

    // Kalau bola sudah tidak dalam operan, penerima kembali menjadi pengejar biasa
    // pada tick berikutnya; tugasnya di tick ini harus tetap konsisten.
    if (ball.passTargetId === null) {
      for (let i = 0; i < players.length; i += 1) {
        if (players[i].task === 'receive') players[i] = { ...players[i], task: 'chase' };
      }
    }

    // Cedera saat laga (14 Nov): undian dari RNG terpisah; pemain cedera pincang sampai diganti.
    if (injuriesOn) {
      for (let i = 0; i < players.length; i += 1) {
        const p = players[i];
        if (p.injury || !injuryRng.chance(Math.min(1, injuryChance(p, injuryScale)))) continue;
        players[i] = { ...p, injury: { tick, severity: rollSeverity(injuryRng) } };
        stats.injuries[p.teamId] += 1;
      }
    }

    // 5. Statistik penguasaan bola.
    const holderTeamId = ball.ownerId !== null ? players.find((p) => p.id === ball.ownerId).teamId : null;
    const creditTeamId =
      holderTeamId ?? ball.passTeamId ?? ball.shotTeamId ?? ball.restartTeamId ?? ball.lastTouchTeamId ?? teamIds[0];
    stats.possessionTicks[creditTeamId] += 1;

    // Peristiwa percaya diri (sukses & blunder) diterapkan sekaligus di akhir tick.
    // Statistik per pemain (15 Nov): peristiwa yang sama dicatat ke pstats; assist = pengoper terakhir
    // yang sukses ke tim pencetak gol (≤ 8 dtk, belum direbut lawan).
    let pstats = prev.pstats ?? {};
    let lastPass = prev.lastPass ?? {};
    if (events.length > 0) {
      pstats = { ...pstats };
      lastPass = { ...lastPass };
      for (const [playerId, event] of events) {
        const who = players.find((p) => p.id === playerId);
        if (!who) continue;
        pstats[playerId] = bumpPlayerStat(pstats[playerId], event);
        if (event === 'passCompleted') lastPass[who.teamId] = { id: playerId, tick };
        else if (event === 'passIntercepted' || event === 'dispossessed' || event === 'heavyTouch') delete lastPass[who.teamId];
        else if (event === 'goal') {
          const lp = lastPass[who.teamId];
          if (lp && lp.id !== playerId && tick - lp.tick <= ASSIST_TICKS) pstats[lp.id] = bumpPlayerStat(pstats[lp.id], 'assist');
          delete lastPass[who.teamId];
        }
      }
    }
    for (const [playerId, event] of events) {
      if (!(event in CONFIDENCE_EVENTS)) continue; // peristiwa statistik saja (mis. 'shot')
      const i = players.findIndex((p) => p.id === playerId);
      if (i < 0) throw new Error(`peristiwa "${event}" untuk pemain tak dikenal ${playerId}`);
      players[i] = { ...players[i], condition: applyConfidenceEvent(players[i].condition, players[i].skills, event) };
    }

    // Jeda dimulai di tick ini (gol atau penalti): semua kembali ke bentuk tim, tanpa pengejar/pelari.
    if (pause.pauseTicks > 0) {
      for (let i = 0; i < players.length; i += 1) {
        if (players[i].task !== 'shape') players[i] = { ...players[i], task: 'shape' };
      }
      for (const id of teamIds) Object.assign(teams[id], emptyTeamRoles());
    }
    // Kartu merah (7c): keluarkan pemain, tambal bentuk tim. Kalau yang dikeluarkan pemegang
    // bola mati (eksekutor), rekan terdekat mengambil alih.
    let sentOff = stepSentOff(prev.sentOff, DT);
    let finalPlayers = players;
    if (sendOffs.size > 0) {
      ({ players: finalPlayers, sentOff } = applySendOffs(players, sentOff, sendOffs, tick));
      // Kurang orang: susun ulang kedua bentuk (dengan & tanpa bola) dari taktik tim.
      for (const teamId of new Set([...sendOffs.keys()].map((pid) => players.find((p) => p.id === pid)?.teamId))) {
        if (teamId) finalPlayers = reslotTeam(finalPlayers, teamId, teams[teamId].activeTactics, teams[teamId].shapeBlend);
      }
      if (ball.ownerId !== null && sendOffs.has(ball.ownerId)) {
        const teamId = ball.restartTeamId ?? players.find((p) => p.id === ball.ownerId).teamId;
        const next = finalPlayers
          .filter((p) => p.teamId === teamId && p.role !== 'GK')
          .sort((a, b) => distance(a, ball) - distance(b, ball) || a.id.localeCompare(b.id))[0];
        ball = { ...ball, ownerId: next?.id ?? null };
        if (pause.incident?.takerId && sendOffs.has(pause.incident.takerId)) pause = { ...pause, incident: { ...pause.incident, takerId: next?.id ?? null } };
      }
      if (pause.incident?.takerId && sendOffs.has(pause.incident.takerId)) {
        const teamId = ball.restartTeamId;
        const next = finalPlayers
          .filter((p) => p.teamId === teamId && p.role !== 'GK')
          .sort((a, b) => distance(a, ball) - distance(b, ball) || a.id.localeCompare(b.id))[0];
        pause = { ...pause, incident: { ...pause.incident, takerId: next?.id ?? null } };
      }
      whistle = whistle ? { ...whistle, sentOff: [...sendOffs.keys()] } : whistle;
    }
    const officials = stepOfficials(prev.officials, ball, offsideReferences(finalPlayers, ball), false, DT);
    const subbedOff = stepSentOff(prev.subbedOff ?? [], DT);

    // Transisi & dua bentuk (31 Okt): catat kapan tiap tim baru merebut / kehilangan bola, lalu
    // geser bentuk menuju "dengan bola" (1) atau "tanpa bola" (0). Peran aktif ikut bentuk.
    const nowPoss = possessingTeamId;
    if (nowPoss !== null && prev.possessionTeamId && nowPoss !== prev.possessionTeamId) {
      teams[nowPoss].wonAt = tick;
      teams[prev.possessionTeamId].lostAt = tick;
    }
    for (const id of teamIds) {
      const target = nowPoss === null ? teams[id].shapeBlend : nowPoss === id ? 1 : 0;
      teams[id].shapeBlend = blendStep(teams[id].shapeBlend, target, teams[id].activeTactics);
    }
    finalPlayers = applyActiveSlots(finalPlayers, teams);
    state = {
      ...prev,
      tick,
      teams,
      ball,
      players: finalPlayers,
      sentOff,
      subbedOff,
      stats,
      ...pause,
      lastGoal,
      officials,
      whistle,
      tackleEvents,
      pstats,
      // Peristiwa tick ini (17 Nov, log rekaman): hanya dibaca tampilan, tidak dipakai simulasi.
      tickEvents: events.length || flags.length ? [...events, ...flags] : EMPTY_TICK_EVENTS,
      lastPass,
      possessionTeamId: nowPoss ?? prev.possessionTeamId ?? null,
    };
    state = finishAbandoned(state);
    return state;
  }

  // Maju satu tick. Saat jeda babak atau setelah peluit akhir, tidak ada yang bergerak.
  function step() {
    if (state.period === 'halftime' || state.period === 'fulltime') return state;

    // Jam berhenti selama persiapan kick-off (awal babak & setelah gol).
    const wasPaused = state.pauseTicks > 0;
    advance();
    if (wasPaused || state.period === 'fulltime') return state;
    const periodTick = state.periodTick + 1;
    if (periodTick < HALF_TICKS) {
      state = { ...state, periodTick };
      return state;
    }

    // Peluit akhir babak.
    state = {
      ...state,
      periodTick: HALF_TICKS,
      pauseTicks: 0,
      pauseReason: null,
      pauseElapsed: 0,
      incident: null,
      period: state.period === 'first' ? 'halftime' : 'fulltime',
    };
    return state;
  }

  // Mulai babak kedua: kedua tim bertukar sisi, pemain kembali ke posisi
  // kick-off, dan tim yang tidak kick-off di babak pertama memulai.
  function startSecondHalf() {
    if (state.period !== 'halftime') {
      throw new Error(`startSecondHalf: hanya bisa saat jeda babak, sekarang "${state.period}"`);
    }

    // Pergantian yang diantrikan di babak 1 dijalankan sekarang (aturan 29 Okt).
    state = applySubstitutions(state, state.tick);
    const teams = Object.fromEntries(
      teamIds.map((id) => [id, { ...state.teams[id], attacksRight: !state.teams[id].attacksRight, cornerAt: null, ...emptyTeamRoles() }]),
    );
    const players = state.players.map((player) => {
      const attacksRight = teams[player.teamId].attacksRight;
      const spot = slotToPitch(player.slot, attacksRight);
      return {
        ...player,
        attacksRight,
        ...spot,
        vx: 0,
        vy: 0,
        target: spot,
        task: 'shape',
        tackleCooldown: 0,
        reactionDelay: 0,
        runCooldown: 0,
        condition: recoverAtHalftime(player.condition),
      };
    });
    const kickOffTeamId = teamIds.find((id) => id !== state.firstKickOffTeamId);

    const next = {
      ...state,
      teams,
      players,
      sentOff: state.sentOff.map((p) => ({ ...p, walking: false })),
      subbedOff: (state.subbedOff ?? []).map((p) => ({ ...p, walking: false })),
      ball: createInitialBall(kickOffTeamId),
      ...kickoffPause('kickoff'),
      period: 'second',
      periodTick: 0,
    };
    const errors = validateMatchState(next);
    if (errors.length > 0) throw new Error(`startSecondHalf: state tidak valid:\n- ${errors.join('\n- ')}`);
    state = next;
    return state;
  }

  // Layer manajer: antrikan / batalkan pergantian. Simulasi tetap berjalan; pergantian dijalankan
  // saat babak 2 dimulai (bila diantrikan di babak 1) atau pada bola mati berikutnya di babak 2.
  function queueSubstitution(teamId, outId, inId) {
    state = queueSub(state, teamId, outId, inId);
    return state;
  }
  function cancelSubstitution(teamId, index) {
    state = cancelSub(state, teamId, index);
    return state;
  }
  // Taktik (formasi, mentalitas, tempo, umpan silang): berlaku seketika.
  function setTactics(teamId, changes) {
    const next = applyTactics(state, teamId, changes);
    const errors = validateMatchState(next);
    if (errors.length > 0) throw new Error(`setTactics: state tidak valid:\n- ${errors.join('\n- ')}`);
    state = next;
    return state;
  }

  // Pemahaman taktik bisa berubah sebelum/saat laga (pengguna ganti template atau taktik).
  function setUnderstanding(teamId, d) {
    if (!teamIds.includes(teamId)) throw new RangeError(`setUnderstanding: tim tidak dikenal ${teamId}`);
    if (!(d >= 0 && d <= 1)) throw new RangeError(`setUnderstanding: kekurangan ${d} di luar 0–1`);
    understanding[teamId] = d;
    return state;
  }

  function setScriptMastery(teamId, map) {
    if (!teamIds.includes(teamId)) throw new RangeError(`setScriptMastery: tim tidak dikenal ${teamId}`);
    if (map === null) {
      delete mastery[teamId];
      return state;
    }
    for (const [sid, v] of Object.entries(map)) if (!(v >= 0 && v <= 100)) throw new RangeError(`setScriptMastery: ${sid} di luar 0–100`);
    mastery[teamId] = { ...map };
    return state;
  }

  // Drill (17 Nov): letakkan semua pemain di posisi bentuknya untuk bola di zona tertentu, bola di kaki
  // pemegang, lalu permainan berjalan dari situ (tanpa kick-off / bola mati). Dipakai latihan skema.
  //   teamId: tim penyerang · holderId: pemegang bola · zone: zona skema (bingkai tim)
  function setupDrill({ teamId, holderId, zone }) {
    if (!teamIds.includes(teamId)) throw new RangeError(`setupDrill: tim tidak dikenal ${teamId}`);
    if (!DRILL_ZONES[zone]) throw new RangeError(`setupDrill: zona tidak dikenal ${zone}`);
    if (state.period !== 'first' && state.period !== 'second') throw new Error(`setupDrill: hanya saat babak berjalan (${state.period})`);
    const holder = state.players.find((p) => p.id === holderId);
    if (!holder || holder.teamId !== teamId) throw new RangeError(`setupDrill: pemegang ${holderId} bukan pemain ${teamId}`);
    const otherId = teamIds.find((x) => x !== teamId);
    const ar = state.teams[teamId].attacksRight;
    const box = DRILL_ZONES[zone];
    const toPitch = (pt) => (ar ? { x: pt.x, y: pt.y } : { x: PITCH.length - pt.x, y: PITCH.width - pt.y });
    const clampBox = (pt) => ({ x: Math.min(box.x[1], Math.max(box.x[0], pt.x)), y: Math.min(box.y[1], Math.max(box.y[0], pt.y)) });
    // Titik bola: posisi alami pemegang untuk bola di tengah zona, dijepit ke dalam zona.
    const center = { x: (box.x[0] + box.x[1]) / 2, y: (box.y[0] + box.y[1]) / 2 };
    const weights0 = zoneWeights(center);
    const tactics = state.teams[teamId].activeTactics;
    const anchorAt = (p, ballPitch, phase, tac, w) => computeAnchor({ ...p, slot: zonedSlot(p, tac, phase === 'attack' ? 'in' : 'out', w) }, ballPitch, p.attacksRight, phase);
    const natural = toTeamFrame(anchorAt(holder, toPitch(center), 'attack', tactics, weights0), ar);
    const ballTeam = clampBox(natural);
    const ballPitch = toPitch(ballTeam);
    const weights = zoneWeights(ballTeam);
    const oppTactics = state.teams[otherId].activeTactics;
    const oppWeights = zoneWeights(toTeamFrame(ballPitch, state.teams[otherId].attacksRight));
    const players = state.players.map((p) => {
      const spot =
        p.id === holderId ? ballPitch : p.teamId === teamId ? anchorAt(p, ballPitch, 'attack', tactics, weights) : anchorAt(p, ballPitch, 'defend', oppTactics, oppWeights);
      return { ...p, x: spot.x, y: spot.y, vx: 0, vy: 0, target: spot, task: p.id === holderId ? 'hold' : 'shape', tackleCooldown: 0, reactionDelay: 0, runCooldown: 0 };
    });
    const teams = Object.fromEntries(teamIds.map((id) => [id, { ...state.teams[id], ...emptyTeamRoles(), script: null, scriptCooldowns: {} }]));
    const ball = { ...createInitialBall(teamId), x: ballPitch.x, y: ballPitch.y, ownerId: holderId, restartKind: null, restartTeamId: null, lastTouchTeamId: teamId, heldTicks: 0 };
    const next = { ...state, players, teams, ball, pauseTicks: 0, pauseReason: null, pauseElapsed: 0, incident: null, whistle: null, possessionTeamId: teamId, periodTick: 0 };
    const errors = validateMatchState(next);
    if (errors.length > 0) throw new Error(`setupDrill: state tidak valid:\n- ${errors.join('\n- ')}`);
    state = next;
    return state;
  }

  return {
    getState: () => state,
    step,
    startSecondHalf,
    queueSubstitution,
    cancelSubstitution,
    setTactics,
    setUnderstanding,
    getUnderstanding: (teamId) => understanding[teamId] ?? 0,
    setScriptMastery,
    setupDrill,
  };
}
