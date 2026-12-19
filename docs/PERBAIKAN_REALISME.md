# Perbaikan integritas dan kalibrasi realisme — 19 Desember 2026

## Tujuan dan cakupan

Menindaklanjuti audit simulasi (PR #6) dengan mendahulukan bug yang dapat direproduksi. Detail sistem dipertahankan; penambahan UI hanya berupa status yang membantu keputusan manajer. PR ini mandiri terhadap PR audit, tidak mengubah tampilan secara besar-besaran.

## Perbaikan

| Temuan audit | Perubahan | Cara memeriksa |
|---|---|---|
| A01: 5 kesempatan ganti di luar jeda | Maksimal 5 pemain, 3 penghentian permainan per tim; beberapa pergantian pada bola mati yang sama dihitung satu kesempatan; jeda babak tidak dihitung. AI dapat mengantrikan dua sekaligus. | Regresi tiga jendela, jendela sama, jatah habis, jeda babak. |
| A01: tim <7 masih bermain | Pertandingan berhenti; statistik kejadian tetap asli. Keputusan desain game: skor administratif 0–3 bagi tim yang tidak memenuhi minimum (0–0 bila keduanya kurang dari 7); bukan klaim sanksi yang selalu berlaku di dunia nyata. | Paksa lima pemain awal keluar dan pastikan simulasi berhenti. |
| A15: pemain tampil singkat kehilangan kontribusi | Semua pemain yang tampil dicatat; rating tetap hanya untuk penampilan minimal 10 menit. Rata-rata rating memakai jumlah penampilan yang dinilai, bukan semua penampilan. | Pemain masuk akhir mencetak gol; gol dan penampilan bertambah, rating tidak dipalsukan. |
| A17: semua kiper absen | Pemain lapangan yang mengisi posisi GK diberi atribut GK darurat 4 sementara, tanpa mengubah stat asli skuad. | Buat semua GK asli absen, bangun tim dan mulai simulasi. |
| A07: waktu absen berdasarkan indeks kalender | Cedera/sakit/izin berakhir pada tanggal (7 hari per satuan pekan). Skors berkurang hanya sesudah klub memainkan pertandingan; dapat bertumpuk dengan cedera. Skors tersisa tidak dihapus pada akhir musim. | Cedera 14 hari, skors dua pertandingan dengan beberapa hari tanpa laga, perubahan musim, migrasi. |

Simpanan v7 dimigrasi menjadi v8: sisa pekan yang dahulu berbasis babak dianggap sebagai sisa pekan kalender pada tanggal simpan. Ini pendekatan konservatif; tanggal cedera asli pada save lama tidak bisa dipulihkan. Statistik lama memakai semua penampilan sebagai jumlah penampilan yang dinilai, sesuai aturan lama. Jumlah hari aktual bukan rekonstruksi historis. Skors masih dihitung lintas ajang sebagai aturan game sederhana; belum ada pemisahan skors domestik/kompetisi.

## Kalibrasi hasil cepat

Acuan: data skor pertandingan Inggris pada audit sebelumnya, [openfootball/football.json](https://github.com/openfootball/football.json): Premier League 2022/23–2024/25 (1.140 laga), Championship 2022/23–2024/25 (1.656 laga yang dapat dibaca), League One 2024/25 (552 laga). Kasta game fiktif memakai liga ini sebagai proksi, bukan menyalin tim atau kompetisi.

Model Poisson mempertahankan `lambda = base × exp(k × selisih kekuatan) × keunggulan kandang`.
Model sebelumnya: base 1,05, k 0,21, kandang ×1,10. Model baru: base 1,28/1,11/1,14 dan k 0,15/0,17/0,17 untuk kasta sama 1/2/3. Keunggulan kandang ×1,20; laga netral tidak memperoleh pengali kandang. Laga lintas kasta mempertahankan base dan k lama. Nilai adalah parameter kalibrasi game, bukan fakta universal sepak bola.

### Hasil uji longitudinal

Model lama: audit 30 seed × 10 musim, 342.000 laga reguler. Model baru: seed 7301–7305 × 2 musim, 11.400 laga reguler, tidak mengubah kontrak atau melakukan transfer. Semua laga pengguna diselesaikan via hasil cepat pada uji ini. Kedua sampel berbeda; bukan perbandingan seed berpasangan.

| Kasta | Gol/laga nyata | Lama | Baru | Menang kandang nyata | Lama | Baru | Selisih ≥3 nyata | Lama | Baru |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3,022 | 2,357 | 2,968 | 45,09% | 39,65% | 44,84% | 18,33% | 14,24% | 17,79% |
| 2 | 2,521 | 2,259 | 2,483 | 43,84% | 38,49% | 41,84% | 11,96% | 10,72% | 13,55% |
| 3 | 2,585 | 2,276 | 2,560 | 43,12% | 39,03% | 43,84% | 13,77% | 11,36% | 14,24% |

Tidak ditemukan kesalahan kalender/klasemen/save pada semua 10 musim, dan 0 dari 6.820 slot starter pengguna berisi pemain absen. Ini bukan bukti semua kombinasi ekstrem aman.

### Uji holdout yang dapat diulang

`node scripts/check-realism.js --calibrate`: 20 seed (7201–7220), 7.600 pasangan tim per kasta dengan susunan awal sama di kedua model, total 22.800 laga per model. Model baru: gol/laga 2,972 / 2,539 / 2,579; kemenangan kandang 44,32% / 42,00% / 42,00%. Model lama: gol/laga 2,466 / 2,321 / 2,326. Seed holdout berbeda dari penalaan awal (7101–7120). Uji statis tidak menggantikan uji musim penuh.

`node scripts/check-realism.js --matches`: ulang 20 pertandingan penuh untuk memeriksa batas pergantian dan invariant akhir laga.
`npm run check`: seluruh pengujian yang sudah ada, ditambah regresi audit.
`npm run build`: bundle produksi.

## Belum diklaim selesai

- Model laga penuh tetap berbeda dari model cepat, termasuk efek kandang/tandang, taktik, volume operan, dan peluang gol; beberapa peringatan kewajaran lama masih ada. Tidak menaikkan peluang tembakan secara global tanpa eksperimen terkontrol.
- Ekonomi: pada seed pasif di uji baru, saldo awal 40 menjadi 458–514 setelah musim pertama dan 981–1.058 setelah dua musim. Model biaya klub, pemasukan, hadiah dan kontrak perlu benchmark rasio biaya/pemasukan dan strategi aktif sebelum diputuskan. Angka ini menunjukkan inflasi anggaran; jangan dianggap realistis.
- Variasi jenis cedera/recurrence dan kontrak menurut usia, level, serta peraturan kompetisi masih perlu kalibrasi. Durasi sekarang memakai kalender yang benar, tetapi distribusi tingkat cedera tidak diubah.
- Jika skuad tersisa kurang dari sebelas pemain tersedia sebelum kick-off, fallback lama masih dapat memilih pemain absen. Perlu desain kebijakan pemain akademi/kelayakan pertandingan yang tidak menciptakan pemain fiktif tanpa pencatatan. Batas <7 selama pertandingan sudah ditangani.
- Rating/menit saat ini dihitung dari proporsi tick keseluruhan pertandingan, termasuk jeda. Ini tidak sama persis dengan menit efektif. Laporan pemain tidak lagi menghilangkan kontribusi.
- Build masih memperingatkan ukuran chunk JS; pengujian UI secara visual belum dilakukan pada PR ini.
