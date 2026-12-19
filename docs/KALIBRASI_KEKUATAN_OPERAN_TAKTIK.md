# Tahap 5 — keseimbangan kekuatan, operan, dan efektivitas taktik (20 Des 2026)

**Titik awal:** draft PR #10, commit `c4a3302846c07cfff5826d17909b3670b48980dc`. Baseline diselesaikan sebelum kode produksi diubah: 268 laga penuh (108 tune + 160 holdout). Tujuan: mempertahankan kedalaman taktik, memberi peluang kejutan, memperbaiki pengambilan keputusan operan, tanpa kenaikan skor buatan, menu baru, perubahan waktu bermain (2 × 5 menit), statistik fiktif, atau perubahan model hasil cepat.

## 1. Acuan sepak bola dunia nyata

- [Premier League 2023/24 — analisis resmi](https://www.premierleague.com/en/news/4027257): rata-rata operan per 90 menit 941, keberhasilan 82,87%, tembakan 27,6; rerata 2017–23 24,9 tembakan per pertandingan. [Opta, data PL musim 2022/23](https://theanalyst.com/articles/stat-viz-quiz-2-manchester-united-kane-and-notable-new-season-notes): Manchester City 89,2%, Nottingham Forest 72,3%. Jadi satu angka keberhasilan semua klub tidak realistis.
- [Anzer & Bauer, Expected passes (2022)](https://doi.org/10.1007/s10618-021-00810-3): risiko dan imbal hasil operan dipengaruhi posisi pemain, bola, arah gerak dan konteks. Akurasi tinggi bukan sendiri ukuran baiknya keputusan.
- [Premier League, tren high turnovers 2023/24](https://www.premierleague.com/en/news/4028988): 1.079 high turnovers berakhir dengan tembakan (2,84 per laga di 380 pertandingan), 526 tembakan fast break, 81 gol fast break. Garis tinggi memampatkan ruang, menimbulkan risiko ruang di belakang dan peluang memancing offside.
- [Jerome dkk., 2024, 1.083 laga elite](https://doi.org/10.1002/ejsc.12209): laju jarak rata-rata fase blok rendah 139 m/menit, fase bertahan cepat 208 m/menit. Bukan perbandingan persis dua tombol pressing di game.
- [DFL Benchmark 2024/25](https://report.bundesliga.de/2425/de/_assets/downloads/DFL%2BBenchmark-Report%2B2024_25.pdf): lima liga besar sekitar 2,55–3,13 gol/laga.

### Kalibrasi perbedaan kekuatan

Hitung ulang 380 skor dari [matriks hasil liga 2023/24](https://en.wikipedia.org/wiki/2023%E2%80%9324_Premier_League#Results) (sumber skor tertera Premier League), klasifikasi berdasarkan selisih **peringkat akhir** menurut [handbook resmi liga](https://resources.premierleague.pulselive.com/premierleague/document/2025/04/11/12d05df7-ce74-43ac-9766-1f3c3594da74/TM1603-PL_Handbook-and-Collateral-2024-25_11.04.25_DIGITAL.pdf#page=373). Cek: jumlah 380 laga, 1.246 gol. Tim berperingkat lebih tinggi disebut kuat; kedua venue digabung.

| Selisih peringkat akhir | Laga | Menang kuat | Seri | Menang lemah | Gol/laga |
|---|---:|---:|---:|---:|---:|
| 1–3 | 108 | 39,8% | 26,9% | 33,3% | 3,11 |
| 4–8 | 140 | 52,1% | 25,7% | 22,1% | 3,19 |
| 9–11 | 60 | 65,0% | 20,0% | 15,0% | 3,40 |
| 12–19 | 72 | 88,9% | 6,9% | 4,2% | 3,60 |

Peringkat akhir adalah klasifikasi retrospektif; tidak sama dengan ukuran kekuatan sebelum pertandingan, dan tidak ada konversi resmi rating game 13–11 atau 15–9 ke selisih peringkat PL. Gunakan sebagai patokan arah dan besaran, bukan paksaan mereplikasi persentase. Target desain yang dipilih: 13 vs 11 kuat menang sekitar 45–75%, 15 vs 9 sekitar 75–95%, bukan 100%.

## 2. Rancangan uji sebelum perubahan

`node scripts/audit-balance.js all` menjalankan 268 laga. Dua bank seed berbeda (81000+, 91000+); roster juga memakai seed independen. Semua 4-4-2 netral, filosofi seimbang; tidak menggunakan pelatih AI, agar perbedaan strategi tidak dicampur perubahan adaptif. Kualitas diuji bergantian sisi; taktik diuji berpasangan dengan roster serta seed sama dan satu sisi diubah. State diperiksa setiap 250 tick dan saat fulltime.

| Skenario | Tune | Holdout |
|---|---:|---:|
| 12 vs 12 | 24 | 40 |
| 13 vs 11 | 24 | 32 |
| 15 vs 9 | 12 | 16 |
| Pressing rendah/tinggi | 8 pasangan | 12 pasangan |
| Operan pendek/langsung | 8 pasangan | 12 pasangan |
| Garis rendah/tinggi vs lawan langsung + serangan balik | 8 pasangan | 12 pasangan |
| **Total laga per model** | **108** | **160** |

Acuan PL mencatat seluruh jenis operan, engine mencatat operan biasa termasuk lemparan ke dalam, sedangkan umpan udara, silang, pindah sisi dan bola panjang terpisah. Operan dan kedalaman tidak boleh dikalikan sembarang untuk mengisi selisih waktu. Kategori short (<15 m), medium (15–<30 m), long (≥30 m) adalah jarak ke penerima saat pelepasan, **bukan** panjang lintasan aktual. Ada 87–92% percobaan yang dapat dilacak kategori penerimanya (passTargetId masih ada setelah tick pelepasan). Operan yang segera selesai/terintersep tidak selalu terklasifikasi; akurasi keseluruhan memakai statistik asli penuh. Pressure = lawan <3 m dari pengoper. High regain = pemilik aktif berpindah tim dalam 40 m dari gawang lawan, tanpa restart; proxy tembakan setelah regain dalam 50 tick, hanya sebelum kehilangan penguasaan berikutnya. Ukuran ini bukan definisi rangkaian event Opta yang identik.

## 3. Percobaan penalaan (24 laga seimbang per kandidat)

| Model | Gol/laga | Tembakan/laga | Operan biasa/laga | Keberhasilan | Kuat menang 13 vs 11 | Kuat menang 15 vs 9 |
|---|---:|---:|---:|---:|---:|---:|
| Lama | 2,58 | 26,17 | 202,1 | 65,4% | 18/24 | 12/12 |
| A: sempitkan rentang fisik; operan lebih akurat, zona pressing | 3,83 | 32,92 | 225,0 | 69,6% | 15/24 | 11/12 |
| B: hindari penghalang dekat, penerima siap, ambang tembak naik | 3,08 | 29,88 | 220,6 | 71,7% | 15/24 | 10/12 |
| C: operan lebih cepat lagi + pilihan aman hampir setara | 3,29 | 33,04 | 239,0 | 70,4% | 13/24 | 12/12 |
| D: kembali B; beri bobot keamanan/jarak sesuai pilihan taktik | 3,25 | 26,08 | 246,3 | 74,4% | 15/24 | 10/12 |

A ditolak karena terlalu banyak peluang/gol. C ditolak karena percepatan operan tidak membuat akurasi lebih baik dan tembakan kembali berlebih. D dipilih dari bank penalaan, kemudian diuji pada bank holdout 160 laga. Tidak menala ulang D dengan hasil holdout.

## 4. Hasil independen (160 laga/model)

### Tim seimbang — 40 laga berpasangan

| Statistik | Lama | D | Acuan |
|---|---:|---:|---:|
| Gol/laga | 2,925 | 2,900 | 2,55–3,13 |
| Tembakan/laga | 28,75 | 24,33 | 24,9–27,6 (PL) |
| Tepat sasaran/laga | 10,53 | 8,15 | 9,9 (PL 23/24) |
| Konversi gol | 10,17% | 11,92% | 11,88% (3,28/27,6) |
| Operan biasa/laga | 198,08 | 249,38 | 941 seluruh jenis, tidak setara |
| Akurasi operan biasa | 67,94% | 74,44% | 82,87% semua jenis (proksi) |
| Pelanggaran/laga | 10,68 | 7,40 | 22,1 |
| Pojok/laga | 2,80 | 2,48 | 10,82 |
| Skor 0–0 | 1/40 | 2/40 | bervariasi |
| Tenaga akhir outfielder bermain penuh | 26,4–27,3% | 34,4–34,7% | indeks game, bukan medis |

Sumber tepat sasaran, pelanggaran dan pojok: [All Football, PL 2023/24](https://m.dongqiudi.com/en/stats/corners/21198). Akurasi naik 6,49 poin persentase; sekitar 6,5 poin, belum mencapai 82,87%. Tembakan dan gol tetap pada kisaran mendekati data profesional. Pelanggaran dan pojok justru turun; **bukan perbaikan menyeluruh**, perlu pekerjaan selanjutnya.

| Kategori operan game (subset teridentifikasi) | Lama | D |
|---|---:|---:|
| Pendek (<15 m) | 82,8% (2.424) | 81,7% (4.408) |
| Menengah (15–<30 m) | 73,1% (3.737) | 78,5% (4.393) |
| Panjang (≥30 m) | 71,4% (772) | 73,5% (385) |
| Ditekan | 69,3% (2.441) | 77,4% (2.839) |
| Tidak ditekan | 80,1% (4.492) | 80,9% (6.347) |
| Cakupan subset | 87,5% | 92,1% |

Angka dalam kurung = jumlah percobaan tercakup, bukan total semua operan. Statistik ini menunjukkan peningkatan peluang memilih/menyelesaikan operan menengah dan lebih sedikit umpan panjang; tidak membuktikan semua jenis operan bertambah akurat.

### Keseimbangan kekuatan (kuat M/S/K)

| Skenario | Lama | D | Gol total/laga lama → D |
|---|---:|---:|---:|
| 13 vs 11 (32) | 22/6/4 | 19/7/6 | 3,28 → 3,56 |
| 15 vs 9 (16) | 16/0/0 | 15/0/1 | 5,44 → 4,19 |

Kemenangan kuat moderat 68,75% → 59,38%; kejutan 12,5% → 18,75%. Ekstrem 100% → 93,75%; tim kuat mencetak 5,19 → 3,63 gol, tim lemah 0,25 → 0,56. Rentang cek desain terpenuhi pada sampel, tetapi hanya 16 laga ekstrem, draw belum muncul, gol 4,19 masih di atas proksi nyata 3,60. Tidak ada skor paksa, handicap tambahan atau manipulasi penalti agar tim lemah menang.

### Efektivitas taktik (12 pasangan untuk tiap perbandingan)

Semua angka berikut untuk tim yang taktiknya diubah, kecuali dinyatakan lawan.

| Aspek | Lama | D |
|---|---:|---:|
| Pressing tinggi/rendah: high regain | 8,1 / 7,2 | 9,8 / 3,3 |
| Pressing tinggi/rendah: tembakan setelah high regain | 3,3 / 3,8 | 4,8 / 1,3 |
| Pressing tinggi/rendah: energi akhir | 28,3% / 30,4% | 36,0% / 46,2% |
| Pendek/langsung: akurasi operan | 69,4% / 60,7% | 79,1% / 62,9% |
| Pendek/langsung: porsi ke depan | 58,6% / 71,6% | 52,2% / 67,7% |
| Pendek/langsung: bola panjang/laga | 0 / 8,6 | 0 / 4,5 |
| Garis tinggi/rendah: umpan lambung lawan ke belakang garis | 6,0 / 0,7 | 5,1 / 0,2 |

Tekanan tinggi menghasilkan +6,42 high regain dibanding blok rendah (interval kasar 95% +4,32 sampai +8,51) dan energi akhir −10,24 poin (interval −16,23 sampai −4,25). Perbedaan gol tim +0,58 dengan interval kasar −0,53 sampai +1,70, jadi tidak terbukti pressing tinggi pasti menang. Gol/laga keseluruhan 3,08 pada keduanya. Gaya pendek menjaga bola lebih baik; langsung maju lebih banyak dan mencoba bola panjang, tidak selalu efektif. Garis tinggi membuka peluang lambung lawan, bukan bukti garis rendah selalu menang.

Proxy high regain shot tim seimbang total 8,2/laga pada kedua model, masih jauh di atas 2,84 Opta dengan definisi berbeda. Ini pekerjaan terbuka, tidak dipalsukan dengan mengubah label atau membatasi jumlah kejadian secara arbitrer.

### Regresi instruksi kelompok

D awal membuat proporsi operan ke rekan grup duabelas seed standar 54,4% → 58,8%, kurang dari syarat kenaikan relatif 15%. Skala bobot grup diselaraskan dengan keamanan (×1,6); hasil 54,4% → 66,0% (kenaikan relatif 21,4%). Pada bank 12 pasangan tambahan seed 12001–12012, tanpa grup 53,1%, konfigurasi lama D dengan grup 58,0%, setelah skala berubah 57,8% (kenaikan 8,9%). Artinya instruksi secara umum berpengaruh di sampel, tetapi peningkatan 15% tidak konsisten di bank kecil lain. Jangan menyatakan efektivitas semua skema kompleks sudah tuntas. Uji taktik sebelumnya tidak menggunakan grup; hasil 160 laga D tidak berubah hanya karena konstanta grup.

### Uji tambahan lintas formasi dan filosofi

40 laga per versi dengan seed baru 111000+, variasi formasi dan filosofi. Baseline tambahan diukur pada checkout PR #10 yang tidak berubah, setelah percobaan utama. Tidak digunakan untuk penalaan.

| Metrik | Lama | D akhir |
|---|---:|---:|
| Gol/laga | 3,80 | 2,73 |
| Tembakan/laga | 29,55 | 24,43 |
| Operan biasa/laga | 203,4 | 253,8 |
| Akurasi operan biasa | 66,3% | 75,4% |
| Menang kandang/seri/menang tandang | 16/7/17 | 18/12/10 |

Hasil agregat membaik, tetapi 40 laga belum cukup untuk menyimpulkan satu formasi atau filosofi unggul. Jalankan `node scripts/audit-balance.js diverse` pada masing-masing versi untuk reproduksi.

## 5. Perubahan kode

- Rentang profil pemain profesional: laju maksimum 7,0–8,8 → 7,3–8,7 m/s; akselerasi 3–5 → 3,4–4,6 m/s²; reaksi 0,45–0,18 → 0,39–0,23 detik. Range duel tekel dipersempit (koefisien keterampilan 0,03→0,024; kekuatan 0,015→0,012). Nilai stat permanen, kemampuan per posisi, stamina, cedera dan kondisi tidak diubah.
- Simpangan operan (radian) dari 0,09–0,018 → 0,064–0,014, kekuatan 0,11–0,027 → 0,075–0,023, kecepatan tiba 4,5–6 → 5,5–7,5 m/s. Penghalang yang sudah berada di jalur awal tiga meter menurunkan skor dan membuat jalur tidak aman. Penerima yang dituju tanggap pada bola; lawan tetap dapat memotong operan.
- Bobot keamanan naik dari 1→1,6 dan jarak 0,01→0,025; bobot keamanan menurun relatif untuk gaya langsung. Jangan memaksa umpan ke depan yang diprediksi berisiko di sepertiga sendiri bila ada keluar aman. Gaya langsung tetap menggunakan keputusan bola panjang. Semua hasil tetap simulasi gerak/bola.
- Pressing rendah/sedang tidak mengirim pengejar jauh di luar zona untuk operan lawan, tetapi pemain yang sudah dekat lintasan masih bisa memotong. Garis bek dan taktik kompleks tetap dipertahankan.
- Ambang tembakan dasar 0,10→0,115 dan di bawah tekanan 0,07→0,083 agar peningkatan operan tidak menyebabkan volume tembakan berlebih. Kedua sisi gawang masih dinilai. Bobot grup ×1,6 untuk mengikuti bobot keamanan; tidak menjamin gol/operan berhasil.

## 6. Reproduksi dan batasan

`node scripts/audit-balance.js tune`, `node scripts/audit-balance.js holdout`; gunakan script yang sama pada checkout commit PR #10 untuk baseline. `node scripts/audit-balance-groups.js 1 12` dan `node scripts/audit-balance-groups.js 12001 12`. Hasil ringkas dan hitungan asli tersimpan dalam [balance-calibration-results.json](balance-calibration-results.json). Semua skenario selesai, tanpa kegagalan invariant dalam sampling setiap 250 tick/akhir. Pengujian taktik berpasangan 12 seed bukan jaminan statistik tentang semua gaya dan formasi; belum diuji pelatih manusia/browser atau seluruh kompetisi, misalnya kualitas ekstrim 1 vs 20. Tidak ada perubahan tampilan, simpanan, cedera, kalender, atau hasil cepat.

**Tes regresi akhir:** `npm run check` dan `npm run build` exit 0. Bank seed standar check-engine tetap mengeluarkan peringatan gol/laga 4,0 (target 2,4–3,0; versi PR #10 3,8), dan semua 16 laga 15 vs 9 dimenangkan tim kuat di bank tersebut. Tidak menghapus peringatan atau mengubah ambang uji yang lama. Build mengeluarkan peringatan ukuran chunk yang sudah ada. Tidak ada uji browser karena perubahan ini hanya mesin simulasi.

**Kriteria lanjutan**: kalibrasi jumlah pelanggaran, sepak pojok, definisi dan frekuensi high regain, akurasi operan menuju proksi 78–83% tanpa menghentikan serangan; perluasan validasi gaya dan tim beda profil, termasuk kandang/tandang. Jangan merge otomatis: tahap sebelumnya masih draft.
