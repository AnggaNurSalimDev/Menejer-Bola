// Umur, potensi, perkembangan, latihan, kondisi antar-laga (15 Nov, keputusan pengguna: potensi tampil
// sebagai perkiraan bintang; latihan = fokus + intensitas tim; rotasi pemain lelah oleh pengguna +
// tombol sekali klik, klub AI merotasi sendiri).
//
//   pemain += { age, pot (nilai puncak yang bisa dicapai), fit (kondisi 0–100) }
//
//   tiap pergantian bulan (menurut tanggal babak):
//     muda & masih di bawah potensi ─▶ tiap stat berpeluang +1   (umur, menit bermain, latihan)
//     umur ≥ 30                      ─▶ stat fisik berpeluang −1 (makin tua makin sering)
//   tiap babak: yang main kehilangan kondisi; kondisi pulih per hari menurut intensitas latihan
//   tiap musim baru: umur +1, yang tua bisa pensiun, pemain muda masuk
//
// Fungsi murni; rng dari pemanggil.

import { TECHNICAL_STATS, GOALKEEPER_STATS, clampStat } from './stats.js';

export const DEV = Object.freeze({
  ages: Object.freeze([17, 35]),
  growth: 0.06, // peluang dasar +1 per stat per bulan, × faktor umur × main × latihan × (sisa potensi / 2)
  ageGrowth: Object.freeze([
    [20, 1.2],
    [23, 1.0],
    [26, 0.6],
    [29, 0.25],
  ]),
  benchGrowth: 0.6, // cadangan berkembang lebih lambat dari pemain inti
  declineFrom: 30,
  decline: 0.03, // peluang −1 stat fisik per bulan per tahun di atas 29
  retireFrom: 34,
  retireAt: 37,
  youthAge: Object.freeze([16, 18]),
  // Kondisi (fit): turun setelah main, pulih per hari.
  recoverPerDay: Object.freeze({ ringan: 13, normal: 11, berat: 9 }),
  aiMatchCost: Object.freeze([28, 40]),
  tiredBelow: 75, // peringatan & tombol "istirahatkan"
  aiRestBelow: 70, // klub AI merotasi pemain di bawah ini bila ada pengganti segar
  freshFrom: 85,
});

export const TRAINING_FOCUS = Object.freeze(['seimbang', 'serang', 'bertahan', 'fisik', 'teknik', 'taktik']);
export const TRAINING_INTENSITY = Object.freeze(['ringan', 'normal', 'berat']);
// Beban latihan (17 Nov, permintaan pengguna: pilih berapa persen latihan & istirahat). load 0–100 =
// porsi hari non-laga yang dipakai berlatih (sisanya istirahat). intensity lama diturunkan dari load
// supaya jalur lama (klub AI, liga tanpa hari demi hari) tetap sama.
export const DEFAULT_TRAINING = Object.freeze({ focus: 'seimbang', intensity: 'normal', load: 60 });
export const LOAD_STEP = 5;
export const intensityOfLoad = (load) => (load < 45 ? 'ringan' : load < 75 ? 'normal' : 'berat');
export const loadOfIntensity = (i) => ({ ringan: 35, normal: 60, berat: 85 })[i] ?? 60;
// Hari demi hari (klub pengguna): pemulihan kondisi per hari menurut jenis hari; perkembangan stat
// dibagi: 30% bulanan (pengalaman laga) + 70% dari hari latihan (±12,7 hari latihan/bulan pada 60%, diukur).
export const DAILY = Object.freeze({ recoverRest: 15, recoverTraining: 5, recoverPostMatch: 20, monthlyShare: 0.3, perTrainingDay: 0.7 / 12.7 });
const INTENSITY_GROWTH = { ringan: 0.8, normal: 1, berat: 1.25 };
export const INTENSITY_INJURY = Object.freeze({ ringan: 0.7, normal: 1, berat: 1.4 });
const FOCUS_STATS = {
  seimbang: [],
  serang: ['finishing', 'dribbling', 'visi', 'keputusan', 'kontrol'],
  bertahan: ['tackling', 'posisi', 'antisipasi', 'duelUdara', 'kekuatan'],
  fisik: ['kecepatan', 'akselerasi', 'kelincahan', 'stamina', 'kekuatan'],
  teknik: ['passing', 'kontrol', 'dribbling', 'finishing', 'visi'],
  taktik: ['keputusan', 'posisi', 'antisipasi', 'visi'], // + mempercepat pemahaman template (league.js)
};
const PHYSICAL = ['kecepatan', 'akselerasi', 'kelincahan', 'stamina'];

export function trainingErrors(t) {
  const e = [];
  if (!t || typeof t !== 'object') return ['latihan tidak valid'];
  if (!TRAINING_FOCUS.includes(t.focus)) e.push(`fokus latihan tidak dikenal: ${t.focus}`);
  if (!TRAINING_INTENSITY.includes(t.intensity)) e.push(`intensitas latihan tidak dikenal: ${t.intensity}`);
  if (t.load !== undefined && !(Number.isInteger(t.load) && t.load >= 0 && t.load <= 100 && t.load % LOAD_STEP === 0)) e.push(`beban latihan tidak valid: ${t.load}`);
  return e;
}

// Nilai keseluruhan pemain: kiper dari stat kiper + posisi, lainnya dari stat teknik (tanpa kecerobohan).
export const overallKeys = (role) => (role === 'GK' ? [...GOALKEEPER_STATS, 'posisi', 'antisipasi'] : TECHNICAL_STATS.filter((k) => k !== 'kecerobohan'));
export function overall(player) {
  const s = player.stats;
  const vals = overallKeys(player.role).map((k) => s[k]).filter(Number.isFinite);
  if (vals.length === 0) throw new Error(`overall: stat kosong untuk ${player.uid ?? player.id}`);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

const round1 = (n) => Math.round(n * 10) / 10;

// Umur & potensi awal. Sisa potensi makin besar untuk yang muda.
export function rollAgePot(player, rng, { age = null } = {}) {
  const a = age ?? 18 + Math.round((rng.next() + rng.next()) * 8); // segitiga 18–34, rata-rata 26
  const ageClamped = Math.min(DEV.ages[1], Math.max(DEV.ages[0], a));
  const ovr = overall(player);
  const head = ageClamped <= 20 ? rng.range(2, 5) : ageClamped <= 23 ? rng.range(1, 3.5) : ageClamped <= 26 ? rng.range(0, 1.5) : 0;
  return { age: ageClamped, pot: round1(Math.min(19.5, ovr + head)) };
}

// Perkiraan potensi (bintang, kelipatan ½) — rentang yang selalu memuat potensi sebenarnya. Lebar
// rentang tetap per pemain (dari uid), jadi tidak berubah-ubah tiap kali dibuka.
// Skala bintang dunia permainan: nilai 7 ≈ ½★, 18 ≈ 5★.
export const toStars = (v) => Math.min(5, Math.max(0.5, Math.round(((v - 7) / 2.2) * 2) / 2));
export function potentialRange(player) {
  if (!Number.isFinite(player.pot)) return null;
  let h = 0;
  for (const ch of String(player.uid ?? '')) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  const below = ((h % 7) / 6) * 1.2; // 0–1,2 poin
  // Ketidakpastian ke atas hanya besar untuk yang masih bisa berkembang.
  const above = (((h >> 3) % 7) / 6) * (player.pot > overall(player) + 0.3 ? 1.2 : 0.3);
  const lo = toStars(Math.max(overall(player), player.pot - below));
  const hi = toStars(player.pot + above);
  return [lo, Math.max(lo, hi)];
}

const ageFactor = (age) => (DEV.ageGrowth.find(([upTo]) => age <= upTo)?.[1] ?? 0);

// Satu langkah perkembangan bulanan untuk satu pemain.
//   starter: masuk susunan efektif · training: { focus, intensity } (klub AI: bawaan)
//   growthScale: pengali peluang tumbuh (hari latihan & bagian bulanan hari demi hari) · decline: ikut menua
export function developMonth(player, rng, { starter = true, training = DEFAULT_TRAINING, growthScale = 1, decline = true } = {}) {
  if (!(growthScale >= 0 && growthScale <= 2)) throw new RangeError(`developMonth: growthScale ${growthScale}`);
  if (!Number.isInteger(player.age)) throw new TypeError(`developMonth: umur tidak valid ${player.uid}`);
  const stats = { ...player.stats };
  const keys = overallKeys(player.role);
  const head = Math.max(0, player.pot - overall(player));
  const grow = DEV.growth * ageFactor(player.age) * (starter ? 1 : DEV.benchGrowth) * INTENSITY_GROWTH[training.intensity] * Math.min(2, head / 2) * growthScale;
  const focus = FOCUS_STATS[training.focus] ?? [];
  let changed = false;
  if (grow > 0) {
    for (const k of keys) {
      if (!Number.isFinite(stats[k])) continue;
      const w = focus.length === 0 ? 1 : focus.includes(k) ? 1.8 : 0.7;
      if (rng.chance(Math.min(0.5, grow * w))) {
        stats[k] = clampStat(stats[k] + 1);
        changed = true;
      }
    }
  }
  if (decline && player.age >= DEV.declineFrom) {
    const q = DEV.decline * (player.age - (DEV.declineFrom - 1));
    for (const k of player.role === 'GK' ? ['refleks', ...PHYSICAL] : [...PHYSICAL, 'kontrol', 'passing']) {
      if (!Number.isFinite(stats[k])) continue;
      const p = PHYSICAL.includes(k) ? q : q / 3;
      if (rng.chance(Math.min(0.5, p))) {
        stats[k] = clampStat(stats[k] - 1);
        changed = true;
      }
    }
  }
  if (!changed) return player;
  const next = { ...player, stats };
  // Potensi tidak pernah di bawah nilai sekarang (pemain yang menurun: potensinya ikut turun).
  const ovr = overall(next);
  return { ...next, pot: round1(player.age >= DEV.declineFrom ? Math.min(player.pot, ovr) : Math.max(player.pot, ovr)) };
}

// Peluang pensiun di akhir musim (umur SETELAH ditambah satu).
export function retireChance(age) {
  if (age >= DEV.retireAt) return 1;
  if (age < DEV.retireFrom) return 0;
  return 0.3 + 0.2 * (age - DEV.retireFrom);
}

// Kondisi karier harian (13 Des): skema moderat, tanpa mengubah pengurasan tenaga di laga.
export function recoverDaily(fit, kind, absent = false) {
  if (!(Number.isFinite(fit) && fit >= 0 && fit <= 100)) throw new RangeError(`recoverDaily: kondisi ${fit}`);
  const rates = { laga: 0, pemulihan: DAILY.recoverPostMatch, istirahat: DAILY.recoverRest, latihan: absent ? DAILY.recoverRest : DAILY.recoverTraining };
  if (!Object.hasOwn(rates, kind)) throw new RangeError(`recoverDaily: jenis hari ${kind}`);
  return Math.min(100, fit + rates[kind]);
}

// Kondisi setelah babak: pulih `days` hari.
export function recover(fit, days, intensity = 'normal') {
  if (!(days >= 0)) throw new RangeError(`recover: hari tidak valid ${days}`);
  return Math.min(100, Math.round(fit + days * DEV.recoverPerDay[intensity]));
}

// Hari latihan (17 Nov): perkembangan terkumpul, bukan undian per stat. Peluang tiap stat sama dengan
// developMonth (× growthScale), jumlahnya ditabung di player.prog; tiap kali tabungan ≥ 1, satu stat
// (dipilih acak sebanding peluangnya — fokus latihan lebih sering) naik +1. Rata-ratanya sama dengan
// undian, tapi kemajuannya terlihat setiap hari (bilah "menuju +1").
//   → { player, ups: [{ stat, to }], gained }   (gained = poin perkembangan hari ini)
export function trainDay(player, rng, { starter = true, training = DEFAULT_TRAINING, growthScale = 1 } = {}) {
  if (!Number.isInteger(player.age)) throw new TypeError(`trainDay: umur tidak valid ${player.uid}`);
  if (!(growthScale >= 0 && growthScale <= 2)) throw new RangeError(`trainDay: growthScale ${growthScale}`);
  const keys = overallKeys(player.role).filter((k) => Number.isFinite(player.stats[k]));
  const head = Math.max(0, player.pot - overall(player));
  const grow = DEV.growth * ageFactor(player.age) * (starter ? 1 : DEV.benchGrowth) * Math.min(2, head / 2) * growthScale;
  const focus = FOCUS_STATS[training.focus] ?? [];
  const chances = keys.map((k) => [k, player.stats[k] >= 20 ? 0 : Math.min(0.5, grow * (focus.length === 0 ? 1 : focus.includes(k) ? 1.8 : 0.7))]);
  const gained = chances.reduce((a, [, c]) => a + c, 0);
  // Tabungan awal disebar menurut uid supaya kenaikan tidak datang serentak di hari yang sama.
  let seed0 = 0;
  for (const ch of String(player.uid ?? player.id ?? '')) seed0 = (seed0 * 31 + ch.charCodeAt(0)) % 1000;
  let prog = (Number.isFinite(player.prog) ? player.prog : seed0 / 1000) + gained;
  const stats = { ...player.stats };
  const ups = [];
  for (let guard = 0; prog >= 1 && guard < 5; guard += 1) {
    const total = chances.reduce((a, [, c]) => a + c, 0);
    if (total <= 0) break;
    let r = rng.next() * total;
    const pick = chances.find(([, c]) => (r -= c) < 0) ?? chances[chances.length - 1];
    stats[pick[0]] = clampStat(stats[pick[0]] + 1);
    ups.push({ stat: pick[0], to: stats[pick[0]] });
    prog -= 1;
  }
  const next = { ...player, stats, prog: Math.round(Math.min(0.999, Math.max(0, prog)) * 1000) / 1000 };
  if (ups.length) next.pot = round1(Math.max(player.pot, overall(next)));
  return { player: next, ups, gained };
}

// Stat yang naik antara dua versi pemain (untuk catatan harian).
export function statUps(before, after) {
  if (before === after) return [];
  return Object.keys(after.stats).filter((k) => after.stats[k] > before.stats[k]).map((k) => ({ stat: k, to: after.stats[k] }));
}
