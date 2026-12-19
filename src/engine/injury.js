// Cedera saat laga (14 Nov, permintaan pengguna).
//
//   tiap tick, tiap pemain lapangan sehat ──peluang kecil (naik bila lelah)──▶ player.injury
//        player.injury = { tick, severity: 'ringan'|'sedang'|'berat' }
//   pemain cedera: pincang (laju & percepatan × INJURY.limpScale)
//   bola mati berikutnya:
//        diantrikan keluar ──────────────────────▶ diganti (juga di babak 1)
//        tim AI, atau pengguna diam > grace ─────▶ diganti otomatis (lini sama; kiper → kiper)
//        tidak ada jatah/cadangan yang sah ──────▶ keluar tanpa pengganti (main 10 orang)
//   akhir laga: daftar cedera dibawa ke liga (lama absen diundi dari severity).
//
// Undian cedera memakai RNG TERPISAH dari RNG laga, supaya urutan acak laga (dan uji ber-seed)
// tidak bergeser hanya karena ada undian tambahan.

export const INJURY = Object.freeze({
  // Cedera yang terlihat saat laga tetap sekitar 0,4/laga; sisanya dapat baru terdeteksi
  // sesudah laga. Paparan memakai menit sepak bola (bukan detik animasi).
  basePerTick: 2.0e-6,
  fatigueBoost: 1.5,
  limpScale: 0.6,
  userGraceTicks: 200,
  matchPer1000h: 23.8,
  postMatchPer1000h: 12,
  trainingPer1000h: 3.4,
  trainingSessionHours: 1.5,
  // Bobot diaproksimasi dari kohort profesional; satu label ringan mencakup 1–7 hari.
  severities: Object.freeze([
    { key: 'ringan', match: 0.48, training: 0.52 },
    { key: 'sedang', match: 0.34, training: 0.35 },
    { key: 'berat', match: 0.18, training: 0.13 },
  ]),
});

export const SEVERITY_KEYS = Object.freeze(INJURY.severities.map((s) => s.key));

export function injuryChance(player, scale = 1) {
  if (!player?.condition) throw new TypeError('injuryChance: pemain tanpa kondisi');
  if (player.injury) return 0;
  const energy = Math.min(1, Math.max(0, player.condition.energy));
  return INJURY.basePerTick * scale * (1 + INJURY.fatigueBoost * (1 - energy));
}

// Peluang cedera time-loss menurut paparan jam. Skala kesiapan dibatasi (+12% pada fit 0),
// bukan konversi biologis dari skor fit. Cedera terlihat dan diagnosis pascalaga tidak ditumpuk.
export function exposureInjuryChance(kind, hours, fit = 100) {
  const rate = { match: INJURY.matchPer1000h, postMatch: INJURY.postMatchPer1000h, training: INJURY.trainingPer1000h }[kind];
  if (!Number.isFinite(rate) || !Number.isFinite(hours) || hours < 0 || !(fit >= 0 && fit <= 100)) throw new RangeError('exposureInjuryChance: paparan tidak valid');
  return -Math.expm1(-rate * hours / 1000 * (1 + 0.12 * (1 - fit / 100)));
}

export function rollSeverity(rng, source = 'match') {
  if (!['match', 'training'].includes(source)) throw new RangeError('rollSeverity: sumber tidak valid');
  let r = rng.next();
  for (const s of INJURY.severities) {
    if (r < s[source]) return s.key;
    r -= s[source];
  }
  return INJURY.severities.at(-1).key;
}

// Hari kalender, bukan kelipatan pekan. Cedera berat memiliki ekor panjang yang langka.
export function injuryDays(severity, rng) {
  if (severity === 'ringan') return rng.chance(0.35) ? rng.int(1, 3) : rng.int(4, 7);
  if (severity === 'sedang') return rng.int(8, 28);
  if (severity === 'berat') {
    const r = rng.next();
    return r < 0.65 ? rng.int(29, 56) : r < 0.90 ? rng.int(57, 120) : rng.int(121, 252);
  }
  throw new RangeError(`injuryDays: severity tidak dikenal ${severity}`);
}

// Kompatibilitas bagi pemanggil yang hanya membutuhkan taksiran pekan.
export const injuryWeeks = (severity, rng) => Math.ceil(injuryDays(severity, rng) / 7);

// Semua pemain yang cedera di laga ini (masih bermain, sudah diganti, atau keluar tanpa pengganti).
export function matchInjuries(state) {
  const all = [...state.players, ...(state.subbedOff ?? []), ...(state.sentOff ?? [])];
  const seen = new Set();
  const out = [];
  for (const p of all) {
    if (!p.injury || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push({ id: p.id, teamId: p.teamId, tick: p.injury.tick, severity: p.injury.severity });
  }
  return out.sort((a, b) => a.tick - b.tick || a.id.localeCompare(b.id));
}
