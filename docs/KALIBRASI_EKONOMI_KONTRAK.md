# Kalibrasi ekonomi & kontrak — tahap 2 (19 Desember 2026)

Lanjutan PR #7 (integritas laga dan kalibrasi skor cepat). Target: keputusan finansial bermakna tanpa menambah beban navigasi atau mengharuskan pemula memahami laporan akuntansi.

## Referensi dunia nyata

- UEFA, [European Club Finance and Investment Landscape](https://ecfil.uefa.com/2025): biaya operasional non-gaji diproyeksikan mencapai 36% pendapatan. Belanja staf nonpemain dan pembiayaan menambah tekanan biaya. Angka tersebut **bukan** persentase universal setiap klub.
- Deloitte, [Annual Review of Football Finance 2026 — Premier League](https://www.deloitte.com/uk/en/services/consulting/research/annual-review-of-football-finance-premier-league-clubs.html): agregat rasio seluruh gaji/pendapatan 65% pada 2024/25. [Review 2025](https://www.deloitte.com/uk/en/about/press-room/deloitte-annual-review-of-football-finance-european-football-market-revenue.html) mencatat Championship 93% (2023/24), serta penerimaan hari laga sekitar 22% dari pendapatan agregat Championship.
- EFL, [perubahan kontrol finansial 2026/27](https://www.efl.com/news/2026/may/15/championship-and-league-one-clubs-approve-changes-to-financial-control-rules/): batas biaya gaji League One 50% turnover (termasuk biaya manajer; ada pengecualian/dukungan). Batas regulasi bukan rata-rata realisasi. Game tidak menyalin hukuman maupun regulasi liga Inggris.
- FIFA, [Global Transfer Report 2025](https://inside.fifa.com/transfer-system/transfer-reports?tab=Men%27s+global+transfer+report+2025), [Fig. 15–16, hlm. 18](https://cdn.fifa.sportsagentinstitute.com/wp-content/uploads/2026/02/26175053/Global-Transfer-Report-2025-1.pdf#page=18): kontrak baru transfer internasional laki-laki (tanpa loan/return) rata-rata 19,5 bulan; umur <18: 35,8, 18–23: 23,3, 24–29: 18,3, ≥30: 13,2. Ini transaksi internasional, bukan durasi kontrak awal yang tersisa pada skuad game.

## Implementasi ekonomi

- Pemasukan sebelumnya dikreditkan 62 kali setiap musim meskipun jadwal padat hanya 3–7 hari. Sekarang bagian tetap, gaji dan operasional dihitung menurut selisih tanggal aktual, termasuk sisa tahun di antara musim. Babak pertama membayar tujuh hari; total interval sama dengan selisih tanggal Piala Super antarmusim (364 atau 371 hari).
- Pendapatan mingguan acuan kasta 1/2/3: 11,7/6,7/4,2 juta mata uang fiktif. Dibobot identitas dan kekuatan klub; bukan dihitung langsung dari beban gaji. Kasta baru diberi bobot 60% pada penyesuaian identitas relatif; kekuatan skuad memengaruhi estimasi dengan faktor dibatasi 0,45–1,20. Pemasukan ditetapkan saat mulai/memasuki klub atau awal musim, sehingga membeli pemain mahal tidak menciptakan pendapatan otomatis. Klub yang terdegradasi mendapat batas bawah 80% pendapatan lama selama satu musim sebagai bantuan transisi (keputusan desain game).
- Bagian penerimaan kandang 15%/22%/20% dari pendapatan tahunan acuan pada kasta 1/2/3, dibagi 19 laga kandang liga; laga kandang piala memberi tambahan. Tandang, idle, dan final piala netral tidak memperoleh penerimaan kandang. Pendapatan tetap tetap masuk sesuai hari.
- Biaya operasional disederhanakan 34% pendapatan mingguan acuan (staf, perjalanan, fasilitas, akademi, dll.). Ini pilihan kalibrasi untuk gameplay, **bukan** pengukuran biaya riil tiap kasta. Gaji aktual kontrak dan hadiah tetap diperhitungkan. Transaksi jual/beli langsung mengubah saldo; laporan arus kas kalender terakhir tidak mengulang transaksi itu.
- Saldo bisa negatif bila berkomitmen pada pengeluaran berlebih; pembelian ditolak ketika tidak mampu, tetapi penjualan masih dapat dipakai untuk memulihkan anggaran. Tidak ditambah hukuman finansial rumit atau permintaan modal pemilik.
- UI Skuad/Bursa menampilkan anggaran + perkiraan arus kas bersih. Rincian penerimaan, gaji, operasional, dan arus kas aktual terakhir dilipat secara default. Saat konfirmasi pembelian, ada peringatan jika proyeksi arus kas mingguan menjadi negatif. Label Indonesia dan Inggris tersedia.

### Kontrak, gaji, pasar

- Kontrak awal (sisa musim) memiliki distribusi berbeda menurut kelompok usia.
- Kontrak baru menggunakan target durasi bulan per usia FIFA dengan variasi deterministik dan pembulatan menuju batas musim terdekat (minimal enam bulan, maksimal empat musim; pemain di bawah 18 tahun maksimal tiga musim). Pemula tidak perlu memilih durasi dalam setiap pembelian. Tampilan memberikan perkiraan bulan tersisa.
- Perpanjangan manual sampai empat musim, maksimum tiga musim untuk usia <18. Penawaran gaji acuan +10% dengan batas bawah gaji kontrak lama. Gaji acuan berasal dari kemampuan saat ini; potensi meningkatkan nilai pasar tetapi tidak serta-merta menaikkan gaji.
- Harga jual maksimum 70% nilai pemain, menyusut secara proporsional ketika sisa kontrak kurang dari 12 bulan. Nilai UI dan transaksi memakai fungsi yang sama. Pemain habis kontrak tetap pergi.
- Saat semua kiper natural pergi pada pergantian musim, akademi menyediakan satu kiper bila skuad memiliki tempat (termasuk jalur klub AI). Tidak membuat pemain pengganti diam-diam di tengah laga.
- Migrasi save v8 → v9: pertahankan saldo, skuad, kontrak/gaji lama, kalender, progres, statistik dan profil. Pemasukan dihitung ulang dengan model baru untuk periode berikutnya; tidak menagih ulang babak lampau.

## Uji longitudinal (holdout)

5 seed independen 8401–8405 × 6 klub (dua per kasta) × 5 musim. Pembanding model lama adalah snapshot PR #7 dengan seed dan klub awal yang sama, strategi pasif. Model baru: pasif + strategi manajer otomatis konservatif. Strategi aktif memperpanjang pemain berguna dalam batas proyeksi kas, membeli maksimal satu peningkatan per musim jika mampu dan menjual cadangan. Semua hasil pertandingan dalam tes ini dihitung cepat.

- Lama: 150 musim = 171.000 laga liga reguler.
- Baru: 300 musim = 342.000 laga liga reguler (150 pasif, 150 aktif). Laga piala tidak dihitung dalam angka ini.
- Seed sama tidak berarti jalur hasil identik: kontrak, regenerasi, susunan, dan perpindahan kasta berubah akibat model baru.

| Saldo rata-rata juta (awal 40) | Lama pasif | Baru pasif | Baru aktif |
|---|---:|---:|---:|
| Akhir tahun 1 | 274,17 | 133,99 | 97,75 |
| Akhir tahun 3 | 1.052,42 | 355,07 | 214,60 |
| Akhir tahun 5 | 1.970,68 | 634,67 | 331,36 |

Persada (klub bawaan): akhir tahun 1 lama 511,32 → baru pasif 127,28 / aktif 94,4; tahun 5 lama 2.506,90 → baru pasif 555,92 / aktif 274,30. Pengurangan rata-rata saldo pasif tahun 5 sekitar **67,8%** pada seluruh sampel, dan **77,8%** pada Persada. Akumulasi tidak dihapus seluruhnya: tabungan dan strategi hemat masih memiliki manfaat.

Strategi aktif: 1.526 perpanjangan, 83 pembelian, 83 penjualan; tidak ada musim dengan saldo negatif pada kedua kebijakan yang diuji. Minimum saldo dalam jalur aktif 18,9. Rasio gaji pemain/pendapatan pada tahun pertama: pasif 55,4%, aktif 59,6%. Biaya operasional terhadap penerimaan aktual 32,7% (berbeda dari parameter 34% karena tambahan laga kandang). Angka gaji ini tidak setara langsung dengan rasio seluruh gaji Deloitte. Kasus stres gaji 10× diuji terpisah: saldo negatif benar-benar terjadi, pembelian ditolak, save tetap valid.

## Uji durasi kontrak baru

20 seed 8301–8320 × roster awal × lima tanggal penandatanganan hipotetis (babak 0,15,30,45,61). Lama: selalu dua musim termasuk musim berjalan; baru: target usia dengan pembulatan batas musim. Total 108.000 contoh; kelompok <18 tidak muncul di roster awal sehingga tidak disimpulkan secara empiris.

| Umur | Sampel | FIFA (bulan) | Lama | Baru |
|---|---:|---:|---:|---:|
| 18–23 | 25.895 | 23,3 | 19,55 | 23,31 |
| 24–29 | 65.120 | 18,3 | 19,55 | 18,30 |
| 30+ | 16.985 | 13,2 | 19,55 | 14,33 |

Pendekatan akhir musim tidak mereplikasi kontrak di bawah enam bulan; distribusi penuh FIFA belum setara, khususnya ekor kontrak sangat pendek. Sisa kontrak awal baru berdasarkan sampel yang sama masing-masing rata-rata 2,41 / 1,87 / 1,39 musim, bukan bulan kontrak baru.

Reproduksi:
- `npm run check`: 349 pemeriksaan lama dan regresi realisme serta ekonomi.
- `node scripts/check-economy.js`: uji kalender, 19 laga kandang liga, tandang/idle, offseason, defisit, transaksi, umur, save v8, kiper akademi.
- `SEED_START=8401 SEED_COUNT=5 SEASONS=5 node scripts/check-economy.js --simulate`: simulasi longitudinal model baru.
- `node scripts/check-economy.js --contracts`: simulasi durasi.
- `npm run build`: build lulus, peringatan ukuran chunk masih ada.
- Angka agregat disimpan di [economy-calibration-results.json](economy-calibration-results.json). Pengujian visual browser dicoba tetapi binary Chromium lokal tidak tersedia; belum mengklaim verifikasi visual.

## Batasan & pekerjaan selanjutnya

- Ekonomi klub AI belum mempunyai kas/ledger mandiri; saat pindah klub, sistem lama menetapkan anggaran klub baru. Belum ada pinjaman, pajak, gaji manajer terpisah, amortisasi transfer, pemasukan stadion spesifik, tanggal penagihan harian atau jendela transfer. Arus kas tiap babak memakai susunan kontrak pada waktu penyelesaian babak (alih-alih membagi interval menurut timestamp tiap pembelian). Angka mata uang fiktif.
- Strategi aktif yang diuji konservatif, bukan bukti bahwa setiap strategi aman dari kebangkrutan. Kualitas skuad, promosi dan profit tetap bervariasi menurut keputusan. Invariant liga lulus, bukan bukti semua metrik sepak bola realistis.
- Distribusi cedera dan keseimbangan laga penuh (gol, operan, gaya/venue) masih memerlukan eksperimen terkontrol terpisah; tiga peringatan kewajaran lama masih ada. Jangan mengubah engine pertandingan hanya demi mengejar rerata tanpa menguji dampak taktik.
