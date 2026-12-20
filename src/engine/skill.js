// Stat teknis → besar ketidaksempurnaan (tahap 5: blunder).
// docs/dokumen-arah-game.md, logika gerak prinsip 6.
//
// SEMUA angka blunder ada di file ini. Setiap baris berisi nilai untuk
// pemain terburuk (stat 1) dan terbaik (stat 20); di antaranya linear.
// Pemain berstat 12 (rata-rata tim contoh) kira-kira sama dengan perilaku
// sebelum tahap 5, sehingga titik nol permainan tidak bergeser jauh.

import { STAT_MIN, STAT_MAX } from './stats.js';

// Rentang disempitkan setelah uji ablasi (tahap 5): rentang lebar membuat
// tim kuat menang 16 dari 16 laga dan tim lemah hampir tidak pernah mencetak gol.
export const BLUNDER = Object.freeze({
  // Passing: simpangan arah operan (radian) dan simpangan kekuatan (bagian dari laju).
  passAngle: { worst: 0.064, best: 0.014, stat: 'passing' }, // ~3,7° … ~0,8°
  passSpeed: { worst: 0.075, best: 0.023, stat: 'passing' },

  // Tempo (28 Okt): Passing → laju operan saat tiba di kaki rekan (m/s; operan tajam lebih sulit dipotong,
  // tetapi lebih sulit dikontrol penerima); Keputusan → pengali lama menahan bola sebelum melepasnya.
  passArrival: { worst: 5.5, best: 7.5, stat: 'passing' },
  holdTempo: { worst: 1.1, best: 0.9, stat: 'keputusan' },

  // Kontrol: peluang sentuhan pertama terlalu jauh, per 10 m/s laju bola datang.
  // Disetel ulang 28 Okt (jalur 1): nilai lama 0,32/0,03 membuat 18% operan berakhir
  // sentuhan buruk (sepak bola nyata: beberapa persen). Sekarang ~6% pada stat 12.
  heavyTouchPer10ms: { worst: 0.12, best: 0.01, stat: 'kontrol' },

  // Finishing: simpangan arah tembakan (radian).
  shotSpread: { worst: 0.10, best: 0.06, stat: 'finishing' }, // ~5,7° … ~3,4°

  // Keputusan: salah menilai keamanan operan (detik, simpangan baku).
  riskMisjudge: { worst: 0.30, best: 0.05, stat: 'keputusan' },

  // Visi: operan terjauh yang masih terpikirkan (meter).
  passVision: { worst: 26, best: 42, stat: 'visi' },

  // Antisipasi: waktu reaksi setelah bola berpindah (detik).
  reaction: { worst: 0.36, best: 0.26, stat: 'antisipasi' },

  // Posisi: pengali ketatnya menjaga lawan.
  markingTightness: { worst: 0.7, best: 1.08, stat: 'posisi' },

  // Duel udara: simpangan arah sundulan ke gawang (radian).
  headerSpread: { worst: 0.16, best: 0.06, stat: 'duelUdara' }, // 2 Nov: 0,2/0,08 → 0,16/0,06 (sundulan terlalu meleset)

  // Kiper — Refleks: jangkauan di kotak sendiri (meter); Tangkapan: geseran peluang tangkap.
  keeperReach: { worst: 1.68, best: 1.92, stat: 'refleks' },
  catchBonus: { worst: -0.15, best: 0.12, stat: 'tangkapan' },
});

// Stat 1–20 → 0–1.
export function normalizeStat(value) {
  if (!Number.isFinite(value) || value < STAT_MIN || value > STAT_MAX) {
    throw new RangeError(`normalizeStat: stat di luar ${STAT_MIN}–${STAT_MAX}: ${value}`);
  }
  return (value - STAT_MIN) / (STAT_MAX - STAT_MIN);
}

// Nilai sebuah baris BLUNDER untuk satu set stat (objek stat 1–20).
export function blunderFromStats(stats, key) {
  const row = BLUNDER[key];
  if (!row) throw new RangeError(`blunderFromStats: baris "${key}" tidak ada`);
  if (!stats) throw new TypeError(`blunderFromStats: stats wajib ada untuk "${key}"`);
  const s = normalizeStat(stats[row.stat]);
  return row.worst + (row.best - row.worst) * s;
}

// Sama, untuk pemain di state pertandingan (stat ada di player.skills).
export function blunder(player, key) {
  if (!player?.skills) throw new TypeError(`blunder: pemain ${player?.id} tidak punya skills`);
  return blunderFromStats(player.skills, key);
}
