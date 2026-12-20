// Aturan khusus kiper.
//
// Menangkap atau menepis: makin kencang tembakan, makin kecil peluang kiper
// menangkapnya. Kalau tidak tertangkap, bola ditepis menjauhi gawang dan
// menjadi bola muntah yang bisa diperebutkan.
// (Stat kiper Refleks/Tangkapan akan memengaruhi ini di tahap blunder.)
//
// Bola di tangan: kiper yang memegang bola di kotak penaltinya sendiri tidak
// boleh ditekel dan tidak ditekan; lawan mundur ke posisinya.

import { PITCH, insideOwnPenaltyArea } from './pitch.js';
import { blunder } from './skill.js';

const EASY_CATCH_SPEED = 10; // m/s: di bawah ini selalu tertangkap
const CATCH_FALLOFF = 20; // m/s: peluang tangkap turun linear sepanjang rentang ini
const MIN_CATCH_CHANCE = 0.2;

const PARRY_SPEED_MIN = 0.25; // bagian dari laju datang
const PARRY_SPEED_MAX = 0.45;
const PARRY_SPREAD = (70 * Math.PI) / 180; // ±70° dari arah ke lapangan

// Peluang menangkap: turun untuk bola kencang, digeser oleh stat Tangkapan
// (kalau kiper diberikan; tanpa kiper = kiper rata-rata).
export function catchChance(ballSpeed, keeper = null) {
  if (!(ballSpeed >= 0)) throw new RangeError(`catchChance: laju tidak valid ${ballSpeed}`);
  const bonus = keeper ? blunder(keeper, 'catchBonus') : 0;
  const raw = 1 - (ballSpeed - EASY_CATCH_SPEED) / CATCH_FALLOFF + bonus;
  return Math.min(1, Math.max(MIN_CATCH_CHANCE, raw));
}

// Tepisan melebar (29 Okt): dulu tepisan SELALU kembali ke lapangan, sehingga sepak pojok hampir
// tidak pernah terjadi (~0,1 per laga; nyata ~10). Kini sebagian tepisan didorong melebar ke samping
// gawang → keluar lewat garis gawang → sepak pojok.
export const PARRY_WIDE_CHANCE = 0.52;

// Arah defleksi ke samping mulut gawang. Titik tuju berada di garis gawang, tetapi
// laju mengikuti momentum asli; gesekan dan pemain lain tetap menentukan bola keluar.
export function wideDeflection(point, attacksRight, speed, rng) {
  const mid = PITCH.width / 2;
  const side = point.y >= mid ? 1 : -1;
  const lineX = attacksRight ? 0 : PITCH.length;
  const targetY = mid + side * Math.max(PITCH.goalWidth / 2 + rng.range(1.5, 6), Math.abs(point.y - mid) + 1);
  const dx = lineX - point.x + (attacksRight ? -0.3 : 0.3);
  const dy = targetY - point.y;
  const length = Math.hypot(dx, dy);
  return { vx: speed * dx / length, vy: speed * dy / length };
}

// Kontak aktual dipakai untuk arah tepisan; fallback untuk pemanggil lama.
export function parryVelocity(keeper, ballSpeed, rng, ballY = null, ballX = null) {
  const base = keeper.attacksRight ? 0 : Math.PI;
  if (rng.chance(PARRY_WIDE_CHANCE)) {
    return wideDeflection({ x: ballX ?? keeper.x ?? (keeper.attacksRight ? 3 : PITCH.length - 3), y: ballY ?? keeper.y }, keeper.attacksRight, ballSpeed * rng.range(0.45, 0.65), rng);
  }
  const angle = base + rng.range(-PARRY_SPREAD, PARRY_SPREAD);
  const speed = ballSpeed * rng.range(PARRY_SPEED_MIN, PARRY_SPEED_MAX);
  return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
}

export function isKeeperHandling(player, ballPoint) {
  return player.role === 'GK' && insideOwnPenaltyArea(ballPoint, player.attacksRight);
}
