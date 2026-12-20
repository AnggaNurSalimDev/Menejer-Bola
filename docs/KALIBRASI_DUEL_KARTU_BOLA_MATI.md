# Tahap 6 — duel, pelanggaran, kartu, bola mati (20 Des 2026)

**Dasar:** draft PR #11, commit `022e3f8ec87fe1fc018b815cafb03b624af6d0bd`. Sebelum menyentuh kode mesin: jalankan 104 laga penuh (40 penalaan, 64 holdout) dan dua bank masing-masing 400 penalti terkontrol. Mesin penuh 2 × 5 menit, waktu pertandingan tetap 90 menit. Tidak mengubah UI, jam, atribut permanen, hasil cepat, kalender, atau model cedera.

## 1. Acuan dunia nyata dan batas perbandingan

- [PL 2023/24, statistik semua 380 laga](https://m.dongqiudi.com/en/stats/corners/21198): 22,1 pelanggaran, 4,36 kuning, 58 merah/380 = 0,153, 10,82 pojok, 27,6 tembakan, 9,9 tepat sasaran per laga. [Statistik lintas musim](https://forecast.zone/stats/premier-league-c2ke88qt): 3,28 gol/laga tahun itu (2,85 pada 22/23, 2,93 pada 24/25).
- [PL, Why penalties are more valuable than ever](https://www.premierleague.com/en/news/4029218): 107/380 = 0,282 penalti/laga; historis rata-rata 78% gol.
- [FotMob, tackles 23/24](https://www.fotmob.com/leagues/47/stats/season/20720/teams/total_tackle_team/premier-league): jumlah 20 klub = 13.420/380 ≈ 35,32 tekel/laga; pemain game bisa mengusahakan tekel, tetapi kemenangan tekel hanya berarti bola terlepas (belum pasti dikuasai). Angka percobaan/tackle sukses game tidak identik dengan statistik provider; jangan menargetkan 35,32 percobaan sebagai keberhasilan menyamai hasil nyata.
- [Opta, tren set-piece](https://theanalyst.com/articles/arsenal-premier-league-set-piece-coaching-stats), [analisis pojok 2024/25](https://theanalyst.com/articles/premier-league-corners-2024-25): ~3–4% pojok berakhir gol (4,2% 23/24 dalam fase pertama). Definisi fase Opta dan proxy 6,5 detik engine berbeda; bukan perbandingan identik.
- [IFAB 12](https://www.theifab.com/laws/2025-26/fouls-and-misconduct/): membedakan pelanggaran biasa, reckless, excessive force; DOGSO mempertimbangkan jarak, arah, control dan posisi/jumlah bek. Tantangan rebut bola dalam kotak sendiri mendapat penalti dan untuk DOGSO upaya bermain bola bisa kartu kuning; engine tidak mencakup seluruh jenis pelanggaran, handball, detail VAR, atau kategori DOGSO tanpa upaya bermain bola. [IFAB 13](https://www.theifab.com/laws/2025-26/free-kicks/), [IFAB 17](https://www.theifab.com/laws/latest/the-corner-kick/): restart sesuai lokasi dan tim terakhir menyentuh bola.

Jangan menambah kejadian acak hanya demi menyamai angka. Waktu fisik game lebih singkat; tekel merupakan sumber utama pelanggaran dan jumlah operan/cross jauh lebih rendah dibanding laga asli. Target sementara: menaikkan frekuensi kontak, memperbaiki penyebab dan fase bola mati, menjaga gol/akurasi/taktik tahap 5; bukan klaim ekuivalensi penuh.

## 2. Metode

`node scripts/audit-setpieces.js all` (104 laga: 24 campuran + 8 pasangan tekanan di tune; 40 campuran + 12 pasangan tekanan di holdout). Seed laga 121000+ / 131000+, seed roster terpisah. Campuran: dua tim rating 12 netral, 4-3-3 fisik vs 4-2-3-1 cepat, 3-5-2 rating 13 vs 5-4-1 rating 11. AI pelatih dan venue dinonaktifkan untuk kontrol; tekanan rendah/tinggi menggunakan roster dan seed sama, satu tim yang diubah. Sampling invariant setiap 250 langkah dan fulltime. `node scripts/audit-penalties.js 141000 400` bank penalaan, `... 151000 400` bank terpisah; penempatan awal sah dari penaltyTargets tanpa mengubah engine, kemudian kick fisik normal, bukan simulasi probabilitas terpisah. Kedua baseline selesai sebelum penyesuaian.

Tambahan `node scripts/audit-setpieces.js confirm`: 40 laga per versi seed 161000+; baseline tambahan dihitung dari checkout PR #11 yang tidak berubah setelah kandidat terakhir dipilih. Validasi utama 64 laga campuran (40 holdout + 24 confirm); 40 laga tekanan berpasangan dilaporkan terpisah. `node scripts/audit-balance.js holdout` untuk regresi tahap 5 dengan distribusi sama. Semua data dihitung dari statistik asli game, bukan pengali pascapertandingan.

## 3. Percobaan dan keputusan

| 24 laga penalaan campuran | Gol | Pelanggaran | Kuning termasuk kedua | Pojok | Penalti |
|---|---:|---:|---:|---:|---:|
| Lama | 2,71 | 7,21 | 2,12 | 2,92 | 0,04 |
| A: percobaan tekel 0,17, peluang foul/peluit lebih tinggi, tepisan 0,65, koreksi fase pojok | 2,88 | 11,75 | 2,79 | 4,25 | 0,42 |
| B: percobaan 0,21; hati-hati kotak, pojok stasioner, blok tendangan bebas, tepisan 0,75 | 2,83 | 13,46 | 3,46 | 4,08 | 0,12 |

B diuji dengan 64 holdout: 40 campuran memiliki 3,00 gol, 15,00 pelanggaran, 3,77 kuning, 4,05 pojok, 0,375 penalti. Akan tetapi batas tes lama tepisan melebar 25–55% dilanggar (75%). Alih-alih mengubah batas, kandidat C menurunkan peluang tepisan melebar ke 0,52 (400 lempar RNG: 52,25%). Tambahan: bonus grup 1,44/0,48 → 1,62/0,54 agar efek grup bertahan setelah interaksi tekel berubah; tes grup 12 pasangan lama 50,1→60,0% (+19,6% relatif), 12 pasangan baru 50,8→62,0% (+22,0%). B sebelumnya 53,6→61,2% (+14,2%, di bawah syarat 15%). Substitusi pada seed 3 gagal tes lama karena #11 terkena merah dan #9 bergeser slot 0,6→0,4: sebenarnya substitusi berhasil, slot baru tepat. Tes sekarang memeriksa slot aktual pemain yang keluar menjelang istirahat (lane dan depth) dan id masuk/keluar, bukan formasi awal. Ini tidak mengubah logika pergantian. Batas lain tidak diturunkan.

## 4. Hasil kandidat C

64 laga campuran dari holdout & confirm, data mentah ringkas dalam `duel-setpieces-results.json`. Kuning = kuning pertama + kedua; merah = langsung + akibat kuning kedua.

| Metrik per laga | PR #11 | C akhir | PL 23/24 |
|---|---:|---:|---:|
| Tekel dicoba | 22,41 | 34,25 | tidak setara |
| Tekel membuat bola lepas | 9,03 | 13,81 | tidak setara |
| Pelanggaran | 8,53 | 14,27 | 22,1 |
| Kuning | 2,58 | 3,70 | 4,36 |
| Merah | 0,219 | 0,188 | 0,153 |
| Pojok | 2,78 | 3,34 | 10,82 |
| FK dari foul (tanpa offside) | 5,70 | 9,69 | tidak tersedia |
| Tembakan FK langsung | 0,30 | 0,55 | tidak tersedia |
| Penalti diberikan | 0,188 | 0,391 | 0,282 |
| Gol | 3,77 | 3,17 | 3,28 |
| Tembakan | 28,77 | 24,91 | 27,6 |
| Tepat sasaran | 10,48 | 8,63 | 9,9 |
| Akurasi operan biasa | 74,28% | 75,48% | definisi berbeda |
| Cedera/laga | 0,422 | 0,406 | tidak identik |

Pada bank holdout campuran 40 laga: gol 3,85→3,525; foul 8,225→14,85; pojok 3,05→3,35. Bank confirm **benar-benar baru setelah pilihan C**, 24 campuran: gol 3,625→2,583; foul 9,04→13,29; pojok 2,33→3,33. Jadi perbaikan foul/kartu muncul di kedua bank, gol bervariasi. 
- Gol tercatat dari fase pojok 36/178 (20,2%) → 4/214 (1,87%). Definisi berubah secara sengaja karena atribusi awal salah: bukan angka efektivitas yang dapat dibandingkan langsung. 4 gol terlalu sedikit untuk kesimpulan pasti; lebih rendah dari proksi nyata. Frekuensi pojok tetap sangat kurang.
- Penalti laga biasa 11/12 → 16/25 gol. Jumlah penalti kecil dan frekuensi akhir **lebih tinggi** dari nyata. Uji penalti kontrol (400 masing-masing): 288/400 → 304/400, dan 277/400 → 291/400; agregat 565/800 (70,625%) → 595/800 (74,375%); PL historis ~78%. Tidak mengklaim bahwa laga normal sudah mencapai 78%. 
- Holdout tekanan rendah vs tinggi: percobaan tekel total 31,33 vs 36,67; foul 13,33 vs 13,33. Confirm 31,12 vs 33,12; foul 11,62 vs 13,75. Tekanan tinggi menambah duel, tetapi tidak memastikan lebih banyak pelanggaran atau menang.
- FK langsung akhir 0/35 gol; sampel kecil tetapi ancaman bola mati belum cukup terkalibrasi. Tidak ada penambahan gol paksa.

## 5. Perubahan mesin

- Peluang mencoba ketika terjangkau 0,10 → 0,21/tick; peluang dasar foul kalah/menang tekel 0,55/0,08 → 0,59/0,10. Kehati-hatian kotak saat mencoba 0,6–0,4 → 0,49–0,30; pengali kemungkinan foul dalam kotak dikembalikan ke baseline. Jarak lihat wasit: fade 0,012→0,007, minimum 0,45→0,65, softCall 0,6–0,95→0,78–0,98. Risiko dari belakang/emosi/kelelahan/ceroboh tetap.
- DOGSO luar kotak: jarak maksimum 36→28 m, posisi tidak terlalu melebar dan tidak sedang bergerak menjauh dari gawang; belum interpretasi IFAB lengkap. 
- Tekel berhasil mengatribusikan sentuhan terakhir ke penekel (bukan otomatis penggiring). Keberhasilan tetap bola lepas, tidak memaksa penguasaan. Garis gawang dihitung ketika bola bergerak keluar, termasuk saat berawal tepat di garis.
- Pojok diputuskan sebelum keputusan permainan terbuka; pemain tidak boleh menekel eksekutor atau membuatnya menggiring, 4 skema tetap tersedia. Fase pojok dimulai saat eksekusi (bukan pemberian) maksimal 65 tick, berakhir pada penguasaan lawan, sapuan udara lawan, gol, pelanggaran penghenti, restart dan istirahat. Pojok tidak otomatis menghasilkan tembakan/gol.
- Blok tembakan dekat garis, blok crossing rendah dan tepisan bisa mengarah di luar tiang sesuai momentum asli; gesekan, lintasan dan pemain lain menentukan apakah keluar. Tepisan melebar 0,4→0,52, blok dekat garis 0,48→0,82, cross block 0,40→0,55. Belum ada data asli tentang proporsi jenis tepisan/blok ini: konstanta adalah parameter desain yang diuji, bukan angka resmi.
- Pagar betis bisa memblokir bola FK bila benar-benar beririsan dengan lintasan, termasuk di udara; sebelumnya hanya kiper bisa menyentuhnya. Akurasi penempatan penalti 0,45→0,35 (simpangan lebih kecil); atribut Finishing/Ketenangan dan kiper tetap berpengaruh.
- Tidak mengubah durasi laga, tingkat atribut permanen, hasil cepat maupun UI. Tidak diuji browser.

## 6. Regresi dan status

160 laga pengujian ulang seed tahap 5 (bank 91000+):
- Tim setara (40): gol 2,90→3,075, tembakan 24,33→24,525, akurasi operan 74,44→76,1%.
- Rating 13 vs 11 (32): kuat M/S/K 19/7/6→23/3/6; 15 vs 9 (16): 15/0/1→16/0/0, gol/laga 4,19→4,69. **Regresi keseimbangan ekstrem** pada bank kecil tersebut. Ini perlu dilanjutkan sebelum release; jangan mengubah hasil dengan handicap skor paksa.
- Operan pendek/langsung 79,4% / 67,4%; porsi ke depan 51,3% / 70,2%; bola panjang 0 / 4,2. Press tinggi/rendah: high regain 8,2 / 4,3, energi 35,8% / 43,8%. Umpan lawan ke belakang garis tinggi/rendah 6,4 / 0,7. Trade-off tetap ada pada sampel ini.
- `npm run check` lulus semua pemeriksaan keras, termasuk check-setpieces (garis gawang, DOGSO, kehati-hatian kotak, empat skema pojok, pagar betis, terminasi fase pojok). Peringatan lama gol per laga masih ada, 3,8 pada 16 seed default; target 2,4–3,0, PR #11 4,0. `npm run build` lulus; warning ukuran chunk lama tetap ada.
- Semua 104 baseline, 80 tune, 64 validasi B, 104 validasi C, 40 baseline tambahan dan 160 laga regresi C selesai tanpa kegagalan invariant. Ketidakpastian statistik (khusus event jarang) tetap besar. 

**Status: draft, jangan merge otomatis.** Urutan lanjutan: stabilkan selisih rating ekstrim di berbagai roster/seed independen, kalibrasi jenis foul non-tekel dan duel lainnya, sumber pojok dari aksi sayap/bek, peluang tembakan FK dan pojok. Jangan mengejar jumlah pojok dengan menggelembungkan tepisan. Kalibrasi quick-result menjadi tahap tersendiri. Seluruh antarmuka ramah pemula tidak diubah.
