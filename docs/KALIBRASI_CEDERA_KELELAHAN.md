# Kalibrasi cedera, kesiapan dan pemulihan — tahap 3 (20 Des 2026)

Prinsip: uji sistem PR #8 (`094c305eb8b68b7e62dc08d6c9173b841a0fc880`) **sebelum** mengubah engine. Realisme adalah frekuensi, durasi, dampak dan ketersediaan skuad; tidak perlu menambah menu rumit.

## 1. Acuan sepak bola dunia nyata

- [UEFA Elite Club Injury Study, Ekstrand dkk., BJSM 2021](https://bjsm.bmj.com/content/55/19/1084), [Table 2](https://bjsm.bmj.com/content/bjsports/55/19/1084.full.pdf#page=3): 49 tim, 265 musim-tim, 11.820 cedera pada 1.784.281 jam paparan. Cedera time-loss per 1.000 jam pemain: pertandingan 23,8; latihan 3,4. Rata-rata durasi: pertandingan 21 hari, latihan 18 hari. Bukan jumlah cedera yang memaksa pergantian langsung.
- [Kohort pemain profesional Belanda, Table 4](https://pmc.ncbi.nlm.nih.gov/articles/PMC4495432/): kategori 1–3, 4–7, 8–28, >28 hari. Cedera pertandingan ringan (1–7) 47,7%, latihan 51,7%; berat >28 hari pertandingan 17,6%, latihan 12,3%. Beberapa data durasi pertandingan tidak diketahui.
- [Bengtsson dkk. 2013](https://pubmed.ncbi.nlm.nih.gov/23851296/): jadwal ≤4 hari versus ≥6 hari berkaitan dengan rasio cedera total 1,09, otot 1,32; pengaruh ke hasil pertandingan terbatas. [Bengtsson dkk. 2018](https://pubmed.ncbi.nlm.nih.gov/29101101/) tidak menemukan perbedaan cedera total yang signifikan berdasarkan jeda, tetapi cedera otot lebih rendah setelah ≥6 hari. Jangan mengubah angka fit menjadi klaim sebab-akibat.
- [Silva dkk., systematic review/meta-analysis](https://pubmed.ncbi.nlm.nih.gov/29098658/): beberapa indikator performa masih turun 2–4% pada 72 jam. [Systematic review 2025](https://pubmed.ncbi.nlm.nih.gov/40845278/): beberapa kemampuan pulih pada 72 jam, indikator lain belum; pemulihan berbeda antar pemain. Skor kesiapan game 0–100 bukan hasil pengukuran medis atau persentase performa fisik.

Asumsi model: sesi latihan standar 1,5 jam (bukan durasi universal); pertandingan 90 menit nominal, XI ≈ 16,5 jam pemain per tim. Angka per 1.000 jam dinormalkan terhadap **jam pemain**, bukan jam animasi 10 menit.

## 2. Baseline sebelum perubahan

200.000 percobaan per kategori dengan seed 72613. Untuk probabilitas cedera in-match, akumulasi hazard 6.000 tick pada lintasan energi ilustratif 1 → 0,32; bukan 200.000 pertandingan engine penuh. Pada model awal hanya ada cedera terdeteksi di lapangan; akibatnya total cedera time-loss kurang. AI maksimal satu kejadian per klub per laga, probabilitas dasar 0,2; latihan harian 0,002/sesi. Durasi semua sumber dikalikan tujuh hari.

| Metrik | Acuan | Sebelum | Sesudah |
|---|---:|---:|---:|
| Cedera time-loss pertandingan / 1.000 jam | 23,8 | 11,89 | 24,05 |
| Pertandingan cepat AI / 1.000 jam | 23,8 | 12,11 | 23,32 |
| Latihan / 1.000 jam | 3,4 | 1,42 | 3,47 |
| Rerata hari cedera pertandingan | 21 | 20,31 | 20,43 |
| Rerata hari cedera latihan | 18 | 20,31 | 17,47 |
| Cedera ringan (1–7 hari), pertandingan | 47,7% | 29,95% | 48,14% |
| Cedera ringan (1–7 hari), latihan | 51,7% | 29,95% | 52,02% |
| Cedera berat (>28 hari), pertandingan | 17,6% | 20,05% | 17,88% |
| Cedera berat (>28 hari), latihan | 12,3% | 20,05% | 12,96% |

Baseline maksimum cedera 70 hari, padahal cedera berat memiliki ekor panjang. Durasi rata-rata yang kebetulan dekat tidak membuktikan distribusi benar. Delapan pertandingan penuh (262,67 jam pemain, dua cedera di lapangan) hanya sanity check sampel kecil. Energi akhir outfielder 90 menit rata-rata 35,01%; kesiapan yang terbawa rata-rata 61,03%. Sesudah perubahan, pertandingan itu tetap menghasilkan energi dan cedera di lapangan yang sama; carry menjadi 73,29%.

## 3. Uji jadwal dan pilihan latihan

Lintasan tetap kehilangan 68 poin energi selama laga; 12 laga berturut-turut, tanpa rotasi. Bandingkan kesiapan saat memulai laga ke-12.

| Jeda / pilihan | Lama | Baru |
|---|---:|---:|
| 3 hari, hari kedua latihan | 45% | 91% |
| 3 hari, hari kedua istirahat | 59% | 100% |
| 7 hari, semua hari biasa latihan | 100% | 100% |
| 2 hari, pemulihan saja | tidak diuji pada baseline | 73% |

Pemulihan harian tetap 5/15/20 (latihan/istirahat/hari setelah laga), bukan mengurangi pentingnya istirahat. Carry 45% dari energi terpakai dibatasi maksimum 28% kesiapan awal; dipilih untuk menghindari spiral lelah, bukan angka medis. Jalur cepat menaksir beban pemain lapangan, kiper dan memakai aturan carry yang sama. Kiper dan pemain dengan menit aktual memakai energi dari engine. Jadwal padat ekstrem tetap menguntungkan rotasi. Fit 100 tidak berarti seluruh indikator biologis telah pulih.

## 4. Perbaikan yang dilakukan setelah uji awal

- Cedera terlihat di lapangan **tidak** ditambah frekuensinya. Tambahan diagnosis pada akhir laga berbasis menit aktual, hanya untuk yang belum cedera; laporan cedera dan energi lawan juga dipakai. Jalur cepat memakai peluang per pemain sehingga beberapa pemain bisa cedera, atau tidak seorang pun.
- Latihan menggunakan peluang per jam sesi, pada tanggal latihan nyata. Jalur cepat menghitung sesi sesuai kalender dan porsi latihan, tidak pada hari laga atau hari pemulihan. Mode 0% tidak menghasilkan cedera latihan.
- Durasi hari tepat: ringan 1–7, sedang 8–28, berat 29–252; kelompok berat berupa campuran rentang dengan ekor jarang. Bobot berbeda menurut sumber. Label lama dipertahankan; durasi hari juga tampil pada kabar dan status. Save v9 lama tetap dibaca; lama absen yang sudah ada tidak diundi kembali.
- Pertahankan urutan disiplin, penyelesaian kontrak dan arus kas. Panggil pemain muda dengan kontrak & gaji jika klub akan bermain dan pemain tersedia kurang dari 11, selama masih ada slot maksimal 25. Tidak menambahkan sistem rumah sakit/jenis diagnosis rumit.
- Kondisi dan ketersediaan:**10 musim liga dari setiap model** dengan 26.480 penampilan klub per model. Proporsi pemain absen cedera pada hari pertandingan 3,53% → 7,78%; seluruh absen 5,34% → 9,51%. Sebelum pengaman akademi, 12 dari 26.480 penampilan klub model baru kekurangan pemain sehat; setelah pengaman, 0; minimum tersedia 11. Ini bukan estimasi klinis dan hasil pertandingan dapat berbeda karena cedera/rotasi.

## 5. Batasan dan validasi

- Sumber Eropa profesional dijadikan acuan umum untuk liga fiktif, tidak identik lintas kasta atau posisi. Kasus berat maksimum 252 hari, cedera berulang, lokasi anatomi, penyakit dan risiko individu tidak dikalibrasi khusus. Tidak ada diagnosis klinis.
- Perhitungan tambahan cedera pascalaga berdasarkan menit dibulatkan. AI tidak melacak menit pergantian secara individual; cedera klub tamu nonpersisten mengikuti batasan liga. Pengaman akademi tidak memperbesar batas skuad 25; bila seluruh slot penuh dan tersedia <11, kasus ekstrem masih membutuhkan desain susulan.
- Hasil probabilitas 200.000 percobaan adalah estimasi model dengan lintasan energi tetap; delapan laga penuh membuktikan alur berjalan, bukan insiden empiris berpresisi tinggi. Uji 10 musim memakai hasil cepat dan satu seed per musim; belum menguji seluruh strategi/manajemen manusia.
- Regresi `node scripts/check-health.js` (dimasukkan ke `npm run check`), stress `node scripts/check-health.js --seasons`, sanity `node scripts/audit-health-matches.js`. Baseline: jalankan `scripts/audit-health-before.js` dari salinan commit PR #8 (salin script ke direktori scripts commit tersebut, jangan jalankan pada versi baru). Angka mentah disimpan di [health-calibration-results.json](health-calibration-results.json). 
- Visual belum diverifikasi (tidak ada binary Chromium yang bisa dipakai pada lingkungan lokal); build sukses dengan peringatan ukuran bundle yang sudah ada. Tiga peringatan plausibilitas engine laga penuh masih merupakan pekerjaan fase selanjutnya.
