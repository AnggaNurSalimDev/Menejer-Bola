# Kalibrasi mesin pertandingan penuh — tahap 4 (20 Desember 2026)

**Prinsip:** uji PR #9 (`723462f7af1b890b772080b9494b2320dfe3cf72`) sebelum mengubah kode produksi. Tujuan: realistis dan kompetitif, tidak menambah menu baru atau memperpanjang durasi permainan 2 × 5 menit. Hasil cepat (Poisson) tidak diubah. Tidak ada gol otomatis atau bonus skor untuk mengejar target rata-rata.

## 1. Acuan sepak bola nyata

- [DFL Benchmark Report 2024/25, halaman 6, sumber CIES](https://report.bundesliga.de/2425/de/_assets/downloads/DFL%2BBenchmark-Report%2B2024_25.pdf): gol/laga per liga: Bundesliga 3,13; Premier League sekitar 2,92; La Liga 2,61; Serie A 2,55; Ligue 1 2,93. Ini rerata seluruh klub, bukan hanya pasangan seimbang.
- [Premier League, analisis 2023/24](https://www.premierleague.com/en/news/4027257): 941 operan per 90 menit, akurasi 82,87%, 27,6 tembakan per 90; 2017–23 rata-rata 24,9 tembakan/laga. Musim 2023/24 sangat produktif (3,28 gol/laga; konversi 11,9%, hasil bagi 3,28/27,6).
- [All Football/PL 2023/24, 380 laga](https://m.dongqiudi.com/en/stats/corners/21198): 9,9 tembakan tepat sasaran, 10,82 sepak pojok, 22,1 pelanggaran, 4,36 kuning, 58 merah (0,153/laga), 107 penalti (0,282/laga). Jumlah tepat sasaran/total tembakan ≈ 35,9%, berbeda dari ukuran akurasi yang mengeluarkan tembakan diblok. Statistik ini dari penyedia sekunder.
- [McCarrick dkk., 2021](https://doi.org/10.1016/j.psychsport.2021.102013): keunggulan kandang rata-rata selisih gol +0,29 dengan penonton dalam sampel liga Eropa. Bukan bonus yang berlaku sama untuk semua klub.
- [Jerome dkk., 2024](https://doi.org/10.1002/ejsc.12209): 1.083 laga elite, jarak per menit saat blok rendah 139 m dibanding fase bertahan cepat 208 m. Tidak berarti pressing tinggi otomatis menang, atau kedua kategori persis sama dengan opsi taktik game.
- [Opta Analyst, tren 0–0](https://theanalyst.com/articles/premier-league-changes-killing-off-0-0-draws): skor 0–0 bervariasi antar musim; bukan kejadian yang harus dihapus.

**Unit:** kedua tim digabung per pertandingan penuh (90 menit nominal). Operan engine hanya tercatat pada jalur operan biasa, termasuk lemparan ke dalam; umpan silang, lambung/terobosan udara dan pindah sisi dicatat terpisah. Volume 941 tidak dapat dijadikan target identik bagi engine 10 menit tanpa merombak waktu dan statistik. Energi game bukan persentase kemampuan biologis. Tidak mengalikan angka statistik secara artifisial.

## 2. Baseline dan proses eksperimen

Uji 128 laga penuh **selesai sebelum perubahan produksi**: 60 penalaan (seed skor 31000+), 68 validasi awal (41000+). Pengujian memvariasikan roster dan seed match, memakai 4-4-2 seimbang, AI coach dinonaktifkan agar taktik/kualitas disamakan; tim yang kuat bergantian sisi. Dari 56 laga tim 12 vs 12, gol 2,00; tembakan 18,11; tepat sasaran 7,96; operan 201,00; akurasi 68,1%; pojok 0,95; skor 0–0 sebanyak 7/56. Jadi konversi 11,0% bukan akar utama; volume peluang, aliran dan kejadian bola mati perlu diuji.

| Percobaan, 24 laga seimbang dengan seed identik | Gol | Tembakan | Operan | Akurasi operan | Pojok |
|---|---:|---:|---:|---:|---:|
| Baseline penalaan | 2,21 | 18,46 | 203,54 | 67,6% | 0,88 |
| C1: operan aman diutamakan | 0,83 | 8,29 | 320,46 | 74,8% | 1,00 |
| C2: alternatif aman hanya jika maju | 1,38 | 18,79 | 209,58 | 66,8% | 2,29 |
| C3: tanpa preferensi konservatif, tembakan lebih kuat | 2,25 | 18,04 | 198,92 | 67,1% | 2,12 |
| C4: evaluasi bidikan dua sisi gawang | 3,08 | 26,62 | 196,17 | 68,9% | 3,38 |
| C5: tenaga dan ambang lebih konservatif | 2,92 | 26,46 | 197,12 | 67,4% | 2,17 |
| C6: kurangi efek spiral psikologis/fisik | 2,46 | 24,04 | 199,46 | 68,0% | 2,21 |

C1/C2 ditolak: terlalu sedikit gol. C3 belum memperbaiki volume peluang. C4 mencapai 3,56 gol pada 32 laga seimbang seed 41000+, tetapi terlalu agresif; C5 menghasilkan 2,98 pada 40 laga baru seed 61000+, namun tim 13 vs 11 menang 15/16. C6 dipilih sebagai kandidat tinjauan karena penalaan 13 vs 11 kembali menjadi 10/16 (62,5%), sambil mempertahankan terciptanya peluang. Data 71000+ tidak digunakan untuk menala kandidat ini.

## 3. Uji konfirmasi final

76 laga per model, seed baru dan roster berpasangan. Perbandingan berikut hanya 40 pertandingan seimbang; 36 sisanya untuk level kekuatan dan pressing. Validasi state akhir selesai. Setelah perbaikan bug pergantian eksekutor bola mati, kandidat C6 diulang; hasil agregat konfirmasi sama.

| Metrik | Dunia nyata | Lama | Kandidat |
|---|---:|---:|---:|
| Gol/laga | 2,55–3,13 (5 liga 24/25) | 1,73 | 3,00 |
| Tembakan/laga | 24,9–27,6 (PL) | 17,50 | 25,70 |
| Tepat sasaran/laga | 9,90 | 7,55 | 9,65 |
| Gol/tembakan | 11,9% | 9,9% | 11,7% |
| Pojok/laga | 10,82 | 1,03 | 2,48 |
| Pelanggaran/laga | 22,1 | 10,23 | 10,40 |
| Kuning/laga | 4,36 | 2,83 | 2,48 |
| Merah/laga | 0,153 | 0,150 | 0,175 |
| Penalti/laga | 0,282 | 0,150 | 0,250 |
| Operan biasa/laga | Tidak setara dengan 941 total PL | 200,93 | 200,95 |
| Operan biasa sukses | 82,87% total PL (proksi) | 69,29% | 67,11% |
| Skor 0–0 | Tidak harus nol | 8/40 | 0/40 |
| Tenaga akhir pemain lapangan 90 menit | Tidak ada konversi medis | 30,7–30,8% | 27,4–27,5% |

### Kompetitivitas

| Pasangan | Lama: kuat M/S/K | Kandidat: kuat M/S/K | Gol total/laga lama → kandidat |
|---|---|---|---|
| 13 vs 11 (16 laga) | 9/5/2 | 12/2/2 | 1,88 → 3,31 |
| 15 vs 9 (8 laga) | 8/0/0 | 8/0/0 | 4,00 → 5,63 |

Kejutan masih ada di selisih moderat, tetapi kemenangan tim lebih kuat 75% melebihi target desain internal 30–70% (16 laga, ketidakpastian besar). Selisih kelas ekstrem masih menghasilkan terlalu banyak gol. Tidak ada pemetaan empiris antara rating fiktif 1–20 dan selisih kekuatan klub sungguhan. Pressing tinggi vs rendah (enam pasangan, tim internal home): akhir energi 25,6% vs 26,0%; arah masuk akal, perbedaan kecil, respons taktik tidak boleh dianggap terbukti secara umum.

48 laga venue (24 pasangan, seed 51000+) menguji tim yang sama di kandang dan tandang. Estimasi selisih gol kandang −0,083, interval kasar 95% −0,48 sampai +0,32; acuan +0,29 masih di dalam interval, namun sampel ini tidak mendukung klaim keunggulan positif. Sebelum perubahan, engine tidak memakai venue (efek kausal nol untuk label venue saja). Perlu lebih banyak pasangan sebelum menyesuaikan bonus.

## 4. Perubahan kandidat

- Menilai jalur ke kedua sisi gawang sebelum menembak; pertahankan arah jauh kiper sebagai pemecah seri, tidak memberi gol pasti. Tenaga 22–29,5 m/s mengikuti stat; ambang dasar tetap lama. Kalibrasi lama untuk simpangan tembakan dipertahankan.
- Tepisan/blok/buangan dekat garis gawang dapat membawa bola keluar samping gawang dengan laju yang tergantung momentum; lintasan tetap disimulasikan sehingga corner bukan hadiah acak otomatis.
- Tempo operan biasa sedikit lebih cepat; perubahan statistik: pengoper tidak boleh mencatat operan sukses bila ia sendiri menerima kembali tendangannya, sentuhan buruk yang lepas tidak dianggap sukses.
- Rasa percaya diri akibat gol, kebobolan dan efek kelelahan pada fisik diredam; efek skill tetap ada, energi tidak dipulihkan instan. Gunakan keunggulan fokus kandang kecil hanya untuk venue sungguhan; final netral konsisten dengan model cepat. Venue adalah parameter eksperimen game, bukan ukuran efek yang telah tervalidasi.
- Bobot kelompok taktik ditingkatkan; uji mengukur proporsi operan ke anggota dari seluruh kesempatan ketika pemegang bola anggota (bukan hitungan mentah), 12 seed, tetap mensyaratkan kenaikan relatif 15%.
- Log komentar menyelesaikan percobaan sebelumnya sebelum rebound/tembakan berikutnya menimpa memo. Pergantian pemain pada bola mati kini memindahkan eksekutor dari catatan pergantian aktual, bukan slot formasi yang bisa berubah setelah cedera. Stress seed 99, cedera ×40: fulltime, cedera 5/8, pergantian 3/5; invariant lolos.

## 5. Reproduksi dan keputusan

`node scripts/audit-match.js all` (128 laga penalaan + holdout awal); `node scripts/audit-match.js confirm` (76 laga konfirmasi); `node scripts/audit-match.js venue` (48 laga venue). Untuk baseline, salin **hanya** script audit ke checkout SHA PR #9, jalankan perintah yang sama. `MATCH_WORKERS` opsional (default 6). Ringkasan hitungan asli dan semua eksperimen: [match-calibration-results.json](match-calibration-results.json). Seed dan roster deterministik; urutan baris output worker tidak dijamin.

**Status calon perubahan, bukan kalibrasi tuntas.** Jangan merge otomatis: gol, tembakan dan konversi membaik, tetapi volume operan, pelanggaran, pojok, kartu kuning, ketidakpastian venue, serta selisih kelas masih membutuhkan tahap berikutnya. Sampel 40 laga juga terlalu kecil untuk memastikan frekuensi 0–0. Jangan memakai peningkatan statistik sebagai klaim semua pertandingan realistis. Belum diuji visual/browser atau kontrol manusia; durasi bermain tidak berubah. Laporan statistik kiper masih dapat memasukkan intervensi tembakan yang tidak menuju gawang; model shot-on-target belum menguji ketinggian dan jarak berhenti bola. Build lama memiliki peringatan ukuran bundle.

`npm run check`: invariant engine, terjemahan, rekaman, regresi realisme, ekonomi, kesehatan lolos. **Satu peringatan kewajaran tetap terbuka:** bank seed default (formasi dan filosofi berbeda dari konfirmasi terkendali) menghasilkan 3,8 gol/laga, di atas target internal 2,4–3,0. Tidak melonggarkan rentang tes. `npm run build` sukses; peringatan bundle besar tetap ada. Karena sifat peringatan dan hasil selisih kelas, PR diajukan sebagai draft untuk pemeriksaan, bukan rekomendasi merge produksi.
