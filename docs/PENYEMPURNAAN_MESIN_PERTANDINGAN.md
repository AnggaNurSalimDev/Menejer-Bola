# Tahap 7 — penyempurnaan mesin pertandingan (20 Des 2026)

Dasar: PR #12, commit `1429492fa0ca956510bab59b5c2348ee1ed7420c`. Tidak mengubah UI, model hasil cepat, kalender, data atribut pemain, durasi pertandingan, atau pemulihan. Tujuan: tim kuat tetap punya peluang lebih tinggi tetapi kejutan mungkin; blok rendah dan tipe operan harus punya perbedaan mekanis; bola mati mengikuti fisika, bukan kuota kejadian.

## Acuan nyata

- [Premier League 2023/24, 380 laga](https://m.dongqiudi.com/en/stats/corners/21198): 27,6 tembakan, 9,9 tepat sasaran, 22,1 pelanggaran, 4,36 kartu kuning, 58/380 merah, 10,82 pojok per laga.
- [Premier League — direct free-kick trends](https://www.premierleague.com/en/news/4029342): 11 gol dari 283 tembakan (3,88%) pada 23/24, rentang enam musim 3,62–6,84%. Eksperimen FK di bawah hanya situasi terkontrol, bukan sampel lokasi yang sama dengan PL.
- [Premier League — penalti](https://www.premierleague.com/en/news/4029218): 107/380 ≈ 0,28 penalti per laga, konversi historis sekitar 78%.
- [Opta — set-piece coaching](https://theanalyst.com/articles/arsenal-premier-league-set-piece-coaching-stats): sekitar 4,2% pojok menjadi gol fase pertama pada 23/24. Proxy atribusi pojok engine 6,5 detik tidak sama dengan definisi Opta.
- Referensi kekuatan dan akurasi `KALIBRASI_KEKUATAN_OPERAN_TAKTIK.md`: tim yang unggul ≥12 peringkat akhir PL 23/24 menang 88,9% dalam 72 laga. Rating stat game tidak memiliki konversi langsung ke peringkat akhir liga. Target desain sebelumnya 13–11: 45–75%, 15–9: 75–95%.

## Metode sebelum perubahan

Pada checkout induk yang tidak dimodifikasi, salin dua skrip audit baru (tanpa mengubah engine). Jalankan:

```sh
node scripts/audit-refinement.js all  # 208 laga penuh: 80 tuning, 128 holdout
node scripts/audit-freekicks.js 191000 400
node scripts/audit-freekicks.js 201000 400
```

Roster dan seed pertandingan terpisah. Skenario home/away bergantian untuk beda kualitas, variasi 4-4-2, 4-3-3, 4-2-3-1, 3-5-2, 5-4-1 serta filosofi fisik/cepat/seimbang. AI adaptif serta bonus kandang dimatikan untuk isolasi. Cek state setiap 250 tick dan fulltime; bank tuning dan holdout tidak dicampur. Posisi FK 19/23/27 m dari garis gawang, offset lateral ±6/0 m, kedua arah, instruksi tembak, penempatan awal memakai fungsi engine sendiri dan hasil melalui step normal. Jarak bukan persebaran lokasi semua FK dunia nyata.

Kandidat A: sempitkan perbedaan fisik, reaksi, jangkauan kiper, akurasi/tenaga tembakan dan tekel; perbaiki restart FK serta benturan; tambahkan umpan silang rendah dan clearance di area bahaya. Kandidat B: A + blok rendah lebih pendek antarlini, tekanan lokal di luar zona, clearance sampai kedalaman kotak penalti. B dipilih hanya dengan data tuning. Setelah pilihan B, koreksi teknis kecepatan bola nol pada tick pertama FK, lalu ulang seluruh 208 laga pada kode final. Hasil holdout 128 laga B dan final identik untuk statistik audit. Uji regresi tambahan 160 laga per versi dengan `audit-balance.js holdout`.

| Tune | Induk | A | B |
|---|---:|---:|---:|
| Gol/laga seimbang (24) | 2,54 | 2,21 | 2,88 |
| Pojok/laga seimbang | 3,25 | 3,42 | 3,75 |
| Menang tim 15–9 (24) | 22 | 20 | 18 |
| Gol kebobolan tim lemah blok rendah (6) | 43 | 37 | 35 |

## Hasil holdout final — 40 laga seimbang

| Per laga | Induk | Final | PL 23/24 |
|---|---:|---:|---:|
| Gol | 3,12 | 3,33 | 3,28 |
| Tembakan | 23,27 | 24,10 | 27,6 |
| Tepat sasaran | 8,45 | 8,75 | 9,9 |
| Pelanggaran | 13,57 | 13,62 | 22,1 |
| Kuning termasuk kedua | 3,15 | 3,52 | 4,36 |
| Merah | 0,15 | 0,30 | 0,153 |
| Pojok | 2,75 | 4,72 | 10,82 |
| Penalti diberikan | 0,20 | 0,28 | 0,28 |
| Umpan silang | 13,25 | 14,47 | definisi/volume tidak setara |
| Akurasi operan biasa | 75,64% | 75,92% | tidak setara |

Pojok meningkat 71,82%; masih < setengah angka nyata. Gol fase pojok 3/110 → 4/189 (2,73% → 2,12%): kenaikan frekuensi **bukan** kenaikan konversi. FK laga biasa 0/19 → 2/19 (sampel kecil); penalti 6/8 → 11/11 gol (terlalu kecil untuk klaim akurasi). Angka kartu merah seimbang 6 → 12, perlu ditinjau; penalti tim jauh lebih kuat 29/48 → 31/48 (0,65/laga), di atas benchmark. Jumlah pelanggaran tetap rendah, tidak memaksakan tambahan pelanggaran.

### Kekuatan dan blok rendah

W/D/L dihitung dari tim kuat. Kolom terakhir gol tim kuat, tim lemah.

| Kualitas (laga) | Induk W/D/L | Final W/D/L | Gol kuat, lemah |
|---|---:|---:|---|
| 13 vs 11 (24) | 16/1/7 | 12/8/4 | [51, 20] → [40, 21] |
| 15 vs 9 (48) | 45/2/1 | 36/9/3 | [200, 22] → [164, 29] |
| 15 vs 9, blok rendah (8) | 8/0/0 | 7/1/0 | [40, 3] → [31, 4] |
| 15 vs 9, netral (8) | 8/0/0 | 7/1/0 | [27, 3] → [32, 1] |

15 vs 9: 93,75% → 75%; rata-rata gol kuat 4,17→3,42, lemah 0,46→0,60. 13 vs 11: 66,7%→50%. Uji tambahan 160 laga/model pada bank tahap 5: 15 vs 9 (16), W/D/L 16/0/0 → 15/1/0; 13 vs 11 (32), 23/3/6 → 22/4/6. Gabungan dua bank berbeda: 15 vs 9, 61/64 (95,31%) → 51/64 (79,69%); 13 vs 11, 39/56 (69,64%) → 34/56 (60,71%). Blok rendah tim lemah masih tidak otomatis lebih efektif daripada strategi netral (31 vs 32 kebobolan pada 8 pasangan final; sebelumnya 40 vs 27). Tetap ada dampak pilihan yang masuk akal, bukan taktik selalu menang.

### Regresi pilihan taktik (12 pasangan)

| Metrik | Induk | Final |
|---|---:|---:|
| Pemain menekan per tick defensif, tekanan rendah | 0,18 | 0,29 |
| Pemain menekan per tick defensif, tekanan tinggi | 0,80 | 0,78 |
| Operan ke depan teridentifikasi, pendek | 51,31% | 53,78% |
| Operan ke depan teridentifikasi, langsung | 70,24% | 65,60% |
| Gol kebobolan blok rendah vs lawan langsung | 2,00 | 1,42 |
| Gol kebobolan garis tinggi vs lawan langsung | 1,58 | 1,83 |

Kualitas seimbang bank kedua: akurasi 76,06% → 75,34%, sedikit turun. Jumlah tekanan rendah meningkat karena pemain menekan lawan yang benar-benar dekat, masih jauh di bawah tekanan tinggi. Operan langsung tetap lebih progresif. Tidak ada klaim satu taktik pasti unggul.

### Tendangan bebas terkontrol

| Bank | Induk gol | Final gol | Induk blok | Final blok |
|---|---:|---:|---:|---:|
| Tuning 400 | 0 | 10 | 381 | 175 |
| Holdout 400 | 1 | 11 | 381 | 175 |
| Total 800 | 1 (0,125%) | 21 (2,625%) | 762 (95,25%) | 350 (43,75%) |

2,625% masih di bawah 3,88% PL. Dari 27 m hanya 1/264 gol final; tidak memaksakan peningkatan. Waktu permainan 2×5 menit fisik, sehingga angka event volume tidak identik dengan pertandingan 90 menit nyata; tidak mengubah jam permainan tanpa keputusan pengguna.

## Perubahan teknis

- Rentang laju maksimum 7,3–8,7 → 7,5–8,5 m/s, akselerasi 3,4–4,6 → 3,55–4,45 m/s²; reaksi 0,39–0,23 → 0,36–0,26 detik; jangkauan kiper 1,6–2,0 → 1,68–1,92 m. Tembakan 22–29,5 → 23–28,5 m/s, simpangan 0,11–0,05 → 0,10–0,06 radian. Bobot beda stat tekel/kekuatan sebesar 75% dari induk, tanpa menyamakan pemain atau memodifikasi nilai permanennya. Faktor foul kotak 0,40–0,15 → 0,34–0,12.
- Blok rendah: kedalaman antarlini ketika bertahan ×0,78, lebar ×0,9 (sebelumnya ×0,8 tambahan) agar tidak membuka sayap berlebihan; coverRange 36→30 m. Pemain dengan tekanan zonal tetap boleh menekan dalam radius 5 m di luar zona. Bek tetap menjaga rest-defense dengan bola.
- FK: radius benturan outfielder pada tembakan langsung dibatasi 0,58 m (bukan radius duel udara 1,4 m); tinggi sasaran 1,6→2,0 m. Bola diam di lokasi pelanggaran sampai dilepas; lawan tidak menekan sebelum restart; jika bukan tembak/cross, pilih operan sah, bukan dribel. Kiper tetap memakai jangkauan sesuai stat.
- Umpan silang datar dekat garis gawang (≤20 m, jarak sasaran 7–28 m) adalah lintasan umpan biasa; statistik cross terpisah dan dicatat saat diterima. Clearance awal saat ditekan dan tidak ada operan aman di kedalaman kotak penalti. Defleksi memakai titik kontak bola, klasifikasi keluar memakai batas lapangan paling awal. Tidak ada target kuota pojok/gol.
- Tambah regresi batas garis, cross rendah dua arah, jangkar blok rendah, FK stasioner dan aturan bola mati; data ringkas untuk reproduksi di `refinement-results.json`.

## Batas dan tindak lanjut

Prioritas selanjutnya bukan mengulang tuning yang sama: audit penyebab kartu merah dan penalti pada tim yang sangat timpang, peluang set piece >25 m, volume cross/corner dan foul dalam kaitan kompresi waktu pertandingan, plus validasi pertandingan karier dengan AI adaptif dan venue. Belum ada pengujian UI visual atau uji permainan manusia. Tidak ada jaminan seluruh distribusi liga nyata sama persis.

Validasi: seluruh `npm run check` keluar 0 (termasuk check-engine, check-recording, check-realism, check-economy, check-health dan check-setpieces). Grup taktik 49,7% → 64,0% dalam uji regresi lama, tidak mengubah bonus grup. Semua 208 laga final dan 160 laga regresi tambahan selesai dengan invariant valid. `npm run build` keluar 0; peringatan lama chunk JS >500 kB masih ada.
