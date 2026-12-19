# Audit realisme Menejer Bola — Tahap 2 (pilot)

19 Desember 2026. Basis engine: `10c15462bfdca48bbabe9f071f7b1417371cc999` (main saat audit). Riset dan kerangka awal: [PR #5](https://github.com/AnggaNurSalimDev/Menejer-Bola/pull/5). **Tidak ada perubahan engine/UI, angka atau format save.** Hasil ini menguji beberapa metrik di seluruh 17 domain, bukan sertifikasi lengkap seluruh submetrik.

## Ringkasan keputusan

1. **P0 bug/integritas:** perbaiki kegagalan saat semua kiper absen (reproduksi), statistik gol/assist pemain yang bermain <10 menit (reproduksi), 5 kesempatan penggantian di luar jeda (40/40 tim-laga), penanganan tim <7 pemain (forced-state test). Periksa pemulihan cedera berdasarkan tanggal aktual alih-alih indeks babak.
2. **P0 keseimbangan:** samakan distribusi simulasi cepat dan penuh pada konteks yang sepadan; uji keunggulan kandang nyata dan efek gaya secara terpisah. Baseline 2,66 gol/laga dengan gaya berbeda, tetapi 1,98 pada dua tim identik dalam gaya/formasi. Jangan menyetel output gol langsung.
3. **P0 alur pertandingan:** sepak pojok, operan dan foul sangat rendah secara absolut. Karena 90 menit dipadatkan menjadi 10 menit aktif, pertahankan kenyamanan dan uji rasio, timing serta variasi; jangan menambah kejadian sekadar mengejar statistik.
4. **P1 karier:** cek ekonomi jangka panjang, durasi kontrak usia, regenerasi dan distribusi cedera. Skema pemulihan 60% latihan saat ini tidak menunjukkan kelelahan ekstrem dalam pilot 2 seed; 100% punya biaya fisik yang terlihat. Jangan membalik perubahan pemulihan tanpa bukti.
5. **Tetap belum diuji:** seluruh mekanik psikologi, data tracking real, xG, formasi/skema penuh vs banyak lawan, tenure manajer dengan kebijakan berbeda, rasio keuangan riil per kasta, distribusi kontrak domestik, gol per 15 menit, detail riwayat penyakit, validasi pada seed/season holdout. Data yang tidak sepadan tidak diberikan skor lulus global.

## Lingkup eksperimen dan replikasi

- **1.040 laga penuh**: 200 kualitas 12:12 (gaya fisik 4-4-2 vs cepat 4-3-3); 120 masing-masing 13:11 dan 15:9 dengan tukar sisi; 80 masing-masing blok rendah, pressing, sayap, kondisi awal 65% pada satu tim; 160 tim dengan formasi 4-4-2 dan filosofi seimbang yang sama; 120 gaya/formasi ditukar. Roster di-roll dari seed 2026 + 31 × seed laga. Tim AI otomatis mengganti pemain kedua sisi. Perbandingan berpasangan untuk seed yang sama; skenario taktik hanya menerapkan `templateBase`, **bukan** seluruh detail jalur/skema template. Tidak dianggap turnamen taktik lengkap.
- **342.000 laga liga reguler cepat**, 30 seed × 10 musim × 3 kasta × 380 laga; semua pertandingan user dalam jalur ini juga quickResult, tanpa transfer/perpanjangan kontrak/intervensi manual; tidak merepresentasikan strategi manajer aktif atau kelelahan engine laga penuh. 18.600 babak kalender diproses (termasuk piala).
- **258 laga penuh dalam 6 pilot karier harian**: seed 1 dan 2 dengan 0/60/100% latihan, menolak tawaran, user tanpa perubahan taktik atau pergantian manual, AI lawan normal. Semua enam musim tuntas. Model ikut memakai kondisi awal dan laporan akhir laga nyata untuk menutup babak. Hanya dua seed per kebijakan; hasil bukan estimasi populasi dan pencapaian piala/keputusan pertandingan membuat jadwal berbeda.
- **20 ulangan laga** untuk mengukur kesempatan pergantian, 40 tim-laga; seed dari baseline ulang, bukan data independen. **20.000 undian cedera** terisolasi; probe kontrak/transfer/psikologi/usia dan kasus tepi. Secara total 1.318 eksekusi laga penuh, termasuk 20 ulangan.
- `npm run check`: lulus (352 baris OK pada log); tidak melakukan build/browser karena tak ada source engine/frontend yang diubah. Seluruh 1.040 laga utama lolos validasi state akhir; bukan bukti semua state intermediate selalu valid. 300 musim jalur cepat lolos validasi liga setelah pergantian musim dan cek fixture/klasemen; pack/unpack pada awal/akhir karier.
- Data nyata: 3.348 pertandingan reguler dalam tujuh musim-liga Inggris, 2022/23–2024/25 dari openfootball (3 musim Premier League, 3 Championship, 1 League One). 24 klub EFL vs 20 klub game: bandingkan rate per laga, bukan total musim. Play-off disaring; tidak menghitung hukuman pengurangan poin; dua file League One 2022/23 dan 2023/24 tidak tersedia (404), dan data 2025/26 yang dicoba belum lengkap di dataset sehingga tidak dipakai. Total PL 2024/25 1.115 konsisten sumber resmi. CI statistik game: mean ± 1,96 SE, proporsi Wilson; hasil berulang dalam karier bersifat berkelompok, tidak diasumsikan independen. Tidak menggunakan ambang lulus universal.

### Berkas

- [game-summary.json](game-summary.json): agregasi seluruh run, seed range, histogram, ukuran sampel, interval, efek berpasangan, karier.
- [real-score-baselines.json](real-score-baselines.json): agregat per kompetisi/musim, histori skor, hash blob sumber, percobaan gagal ditandai. Tidak menyimpan data mentah pihak ketiga.
- [probes.json](probes.json): bukti tes kasus tepi dan uji fungsi.
- Scripts di `scripts/audit-*.mjs` dan `scripts/audit-*.py`. Hasil JSONL mentah hanya di scratch untuk agregasi; tidak memasukkannya ke repo agar repo tetap ringan. Agregat tersimpan; script dapat mengulangnya.

```sh
# Contoh reproduksi setelah checkout commit audit (engine basis tetap sama):
npm run check
mkdir -p /tmp/mb-match /tmp/mb-career /tmp/mb-daily /tmp/mb-real
for item in equal:200 gap2:120 gap6:120 lowblock:80 press:80 wing:80 tired:80 mirror:160 swapstyle:120; do
  scenario=${item%:*}; n=${item#*:}
  node scripts/audit-match.mjs "$scenario" 1 "$n" > "/tmp/mb-match/$scenario.jsonl"
done
for seed in $(seq 1 30); do
  node scripts/audit-career.mjs "$seed" 10 > "/tmp/mb-career/$seed.jsonl"
done
for seed in 1 2; do
  for load in 0 60 100; do
    node scripts/audit-daily.mjs "$seed" "$load" > "/tmp/mb-daily/$seed-$load.jsonl"
  done
done
node scripts/audit-subs.mjs > /tmp/mb-subs.jsonl
node scripts/audit-probes.mjs > /tmp/mb-probes.json
python scripts/audit-aggregate.py /tmp/mb-match /tmp/mb-career /tmp/mb-daily /tmp/mb-subs.jsonl > /tmp/mb-summary.json
# Untuk skor nyata: ambil file path dari register, cocokkan SHA blob dengan agregat;
# contoh unduhan (master dapat berubah, verifikasi snapshot/hash sebelum pembandingan).
for y in 2022-23 2023-24 2024-25; do
  for t in 1 2 3; do
    curl -L -sS "https://raw.githubusercontent.com/openfootball/football.json/master/$y/en.$t.json" -o "/tmp/mb-real/$y-en.$t.json"
  done
done
python scripts/audit-real-scores.py /tmp/mb-real > /tmp/mb-real-summary.json
```

## A01–A05: pertandingan, serangan dan taktik

Per laga, **dua tim digabung**, kecuali persentase. Pembanding PL 2024/25; data event sekunder dari All Football, statistik gol/hasil openfootball dan laporan resmi Premier League; definisi provider tidak seluruhnya identik. Game sudah didesain sebagai pertandingan padat, sehingga selisih event bukan otomatis bug.

| Metrik | Game 200 laga | Pembanding nyata | Interpretasi |
|---|---:|---:|---|
| Gol/laga | 2,66 (CI 2,44–2,88) | 2,93 PL 2024/25 | Dekat target desain 2,4–3,0, satu skenario saja |
| Seri | 23,5% | 24,5% | Dekat deskriptif |
| 0–0 | 7,0% (CI 4,2–11,4%) | 4,2% | Lebih tinggi, pilot |
| Tembakan | 24,22 | 25,9 | Dekat secara jumlah |
| Tepat sasaran | 46,7% | 9,1/25,9 ≈35,1% | Lebih tinggi; definisi shot/save game perlu verifikasi |
| Gol/tembakan | 11,0% | 2,93/25,9 ≈11,3% | Dekat |
| Operan dicoba | 197,84 | 893 | **−77,8%**; skala tempo desain/variasi build-up |
| Operan berhasil | 68,2% | ~83,8% (749/893; 749 diturunkan dari 713/(1−0,0468) pada artikel PL 2025/26, pembagi dapat berbeda) | Arah indikatif, bukan uji lulus |
| Foul | 10,03 | 22,1 | −54,6%; periksa deteksi/tempo |
| Kuning | 2,84 | 4,21 | −32,5%; periksa definisi kartu kedua |
| Merah | 0,17 | 53/380 ≈0,139 | Sampel kecil, jangan tambah kartu tanpa melihat distribusi |
| Sepak pojok | 1,26 | 10,23 | −87,7%; selidiki engine bola keluar, defleksi, penyelamatan |
| Penalti | 0,28 | 83/380 ≈0,218 | Indikatif, kejadian jarang |
| Offside | 0,385 | belum dihimpun sepadan | Ukur dahulu |
| Penguasaan home | 51,69% | bervariasi menurut tim | Bukan acuan tetap |
| Tekel dicoba | 28,17 | belum dihimpun definisi setara | Ukur dahulu |

### Kualitas, gaya dan kandang

| Skenario | n | Gol/laga | Home menang / seri / away menang |
|---|---:|---:|---:|
| 12:12 default fisik vs cepat | 200 | 2,66 | 25,5 / 23,5 / 51,0% |
| 12:12 gaya/formasi sama | 160 | 1,98 | 33,1 / 31,9 / 35,0% |
| 12:12 gaya/formasi ditukar | 120 | 2,69 | 45,0 / 26,7 / 28,3% |
| 13:11 tukar sisi | 120 | 2,87 | tim kuat 60,8%, lemah 10,0% |
| 15:9 tukar sisi | 120 | 4,62 | tim kuat 97,5%, lemah 0,0% |

Tidak boleh menyamakan gaya default dengan efek home advantage. Saat gaya sama, tidak ada bukti kuat keunggulan kandang pada pilot; pembacaan `buildMatchTeams` menunjukkan pengguna selalu memakai id simulasi home meski fixture tandang. Jalur cepat memiliki homeEdge 1,10. Periksa apakah dampak kandang seharusnya diterapkan konsisten; tidak boleh memberi bonus tim user hanya karena id 'home'.

| Perubahan sisi home dibanding default pada 80 seed sama | Δ gol home | Δ gol away | Δ selisih gol | Δ akhir fit pemain outfield yang bertahan |
|---|---:|---:|---:|---:|
| Blok rendah (template dasar) | −0,425 | −0,237 | −0,188 | −0,59 |
| Gegenpress (template dasar) | +0,925 | +0,863 | +0,062 | −4,92 |
| Sayap (template dasar) | +0,113 | 0,000 | +0,113 | −1,05 |
| Awal fit 65 (default taktik) | −0,237 | +0,325 | −0,562 | −30,99 |

Pressing meningkatkan peluang dua sisi, bukan strategi pasti menang; kelelahan bertambah. Blok rendah menekan gol lawan tetapi mengurangi gol sendiri. Belum cukup bukti untuk mengklaim satu formasi dominan/sempurna. Riset berikutnya harus menguji detail penuh, lawan beragam, kualitas dan pemahaman taktik, seed holdout.

## A06–A07: kelelahan dan cedera

**Pilot karier harian** (2 seed per load, mulai skuad 18, tidak rotasi manual):
| Porsi latihan | Jumlah laga | Rerata fit sebelum laga | Outfield starter fit <75 | Fit setelah laga | Cedera laga / non-laga | Perkembangan OVR rata-rata |
|---:|---:|---:|---:|---:|---:|---:|
| 0% | 85 | 99,14 | 0,0% | 58,70 | 15 / 0 | +0,057 |
| 60% | 85 | 97,18 | 2,71% | 56,76 | 12 / 14 | +0,119 |
| 100% | 88 | 87,80 | 20,11% | 49,79 | 13 / 12 | +0,198 |

Jeda 3 hari: fit awal 93,89/88,16/73,57 untuk 0/60/100%; jeda 7 hari 100/99,77/91,64. Pada 60%, 65 dari 85 laga punya jeda 7 hari, sehingga rerata tinggi dapat menyembunyikan kepadatan. Tidak ada outfield starter <50 pada load 0/60; load 100 sekitar 1,14%. Ini menunjukkan skema terbaru cukup wajar untuk jadwal biasa dan memberi trade-off untuk jadwal padat; skala fit internal tidak dapat disejajarkan dengan biomarker nyata. Jumlah cedera beda antar load belum bisa dinyatakan efek kausal, hanya dua seed dan jumlah laga berbeda.

- 68 cedera dalam 200 laga default; 6.574,04 player-hours nominal yang disimulasikan dari tick jam aktif × 90/6000 dan jumlah pemain aktif. **10,34/1.000 jam** dibanding 36,0 time-loss/1.000 jam meta-analisis profesional pria (heterogenitas tinggi). Game menghitung kejadian yang menyebabkan kondisi cedera dan kebutuhan keluar; studi riil mencatat time-loss, bukan semata keluar saat laga. Jangan langsung menggandakan hazard 3,5×; butuh kategori/definisi yang sama dan dampak kelangsungan karier.
- Latihan 60%: 14 cedera non-laga dalam kira-kira 4.078 player-sessions; 100% 12/6.666. Denominator dari pemain tersedia sebelum advanceDay, pendekatan, tanpa durasi jam. **Tidak** dibandingkan langsung dengan 3,7/1000 jam latihan riil.
- 20.000 undian severity: 60,16% ringan, 29,84% sedang, 10,01% berat; rerata angka absen 2,885 'pekan' internal. Sebenarnya `tickAbsence` mengurangi satu tiap **babak kalender**, tidak tiap 7 hari. Kerangka 62 babak berlangsung 279 hari (Agustus–Mei), interval 1 unit 3–7 hari; 10 unit 38–56 hari bila dalam satu musim. Probe aktual awal musim: angka 1,2,3,5,6,10 habis dalam 6,13,16,24,27,45 hari hingga babak berikutnya (keterlambatan observasi karena batch, tidak identik hari pulih tepat). Pada reproduksi harian, absen '1 pekan' bahkan teramati hanya 1 hari. Ini penyimpangan konkret unit/UX; ubah ke tanggal berakhir untuk cedera/sakit/izin, skors berkurang saat **laga klub** yang relevan, dengan migrasi save dan aturan kompetisi jelas.
- Median cedera yang selesai teramati dalam enam karier sekitar 10–10,5 hari per kebijakan, rentang 1–56 hari; 2 masih absen saat akhir pengamatan (censored). Studi Bundesliga media median 7 hari; hamstring tertentu 13 hari, ACL sekitar 205 hari pada ECIS. Tidak ada ekor cedera ACL berbulan-bulan yang jelas dalam kategori sekarang. Jika menambah kedalaman, utamakan distribusi absen pendek dan kasus langka panjang yang dapat dipahami, bukan menyiksa pengguna atau memberikan rekomendasi medis.

## A08–A17: karier, kontrak, transfer, ekonomi dan konsistensi

### Liga nyata vs game cepat (per kasta)

| Kasta | Laga nyata | Gol/laga nyata (rentang musim) | Game 114.000 laga | Seri nyata / game | Menang kandang nyata / game |
|---|---:|---:|---:|---:|---:|
| Premier League / 1 | 1.140 | 3,022 (2,85–3,28) | 2,357 | 23,0 / 25,5% | 45,1 / 39,7% |
| Championship / 2 | 1.656 | 2,521 (2,43–2,68) | 2,259 | 26,2 / 27,5% | 43,8 / 38,5% |
| League One / 3 | 552 | 2,585 (satu musim) | 2,276 | 23,9 / 27,2% | 43,1 / 39,0% |

Jalur cepat secara konsisten menghasilkan skor lebih rendah dan home win lebih jarang dari kelompok riil ini. Bandingkan pada roster 200 laga default: penuh 2,66 vs cepat 2,135 (CI 1,94–2,33); selisih paired +0,525 gol/laga (CI aproksimasi +0,237–0,813), prediksi mean Poisson sebelum cap 2,207. Seri cepat 32,5% vs penuh 23,5%. **Prioritas A17**: gunakan banyak matchup nyata dan parameter style/kondisi sebelum menyetel; jangan samakan semua tim pada 2,93. Baseline mirror penuh 1,975 artinya mengubah hanya base quick bisa memperburuk matchup itu.

Kerangka 20 klub per kasta (380 fixture, 38/klub) valid di 300 musim; 3 klub turun/naik per batas benar (900 perpindahan dari kasta 1, 1.800 dari kasta 2, 900 dari kasta 3 selama 300 musim). Jadwal kombinasi kompetisi tidak boleh dibandingkan dengan jeda liga riil saja. Periksa lebih lanjut efek skors ketika klub tidak bertanding.

### Usia, kontrak, ekonomi

- 250 undian per kombinasi usia × intensitas × status starter, 12 langkah perkembangan bulanan, satu profil skill dan headroom potensi sama (counterfactual): pertumbuhan OVR pada latihan normal starter umur 18 +1,025; 21 +0,875; 24 +0,565; 27 +0,260; 30 −0,111; 33 −0,437; 36 −0,782. Pola bertumbuh/melambat/menurun masuk akal; bukan pembuktian usia puncak nyata (studi rating performa 25–27, tidak setara OVR). Aturan pensiun keras 100% usia 37, tidak ada karier pemain di atas batas tersebut dalam simulasi sekarang. Perlu ragam per posisi, kiper dan outlier.
- 32.400 kontrak awal dari 30 seed (sisa musim, bukan kontrak baru): 8.049/8.032/8.149/8.170 untuk 1/2/3/4 musim. Rata-rata sisa musim <24 tahun 2,507; 24–29 2,503; ≥30 2,525, sehingga hampir independen dari usia. Pembelian selalu 2 musim, perpanjangan maks 3. FIFA GTR 2025 kontrak internasional baru (tanpa loan) rerata 19,5 bulan; usia 18–23 23,3 bulan, ≥30 13,2. Jangan membandingkan sisa kontrak awal dengan nilai kontrak baru; ukur tanggal sign/expiry dan buat variasi usia/negosiasi jika akan membenahi sistem. Tidak mengimpor gaji dolar nyata ke mata uang fiktif.
- 12 skenario beli lalu langsung jual pada seed 2026: semuanya rugi (maks net −1 juta); tidak ada duplikasi atau saldo invalid pada probe ini. Belum uji eksploitasi lebih kompleks, pinjaman atau pasar antarklub (fitur belum setara).
- Ekonomi jalur cepat tanpa belanja/renewal: budget awal 40 juta, rerata akhir musim 1 **514,28**, musim 5 **2.530,44**, musim 10 **4.254,80** (106× saldo awal). Skuad user tetap minimal 18 (pemain akademi mengisi kekosongan), OVR user turun 11,63 → 9,41 sementara OVR dunia naik 10,24 → 11,08; usia dan kualitas dunia perlu pemantauan. Gaji/pemasukan musim 1 48,1%; saldo dari babak idle +135,70 juta pada musim 1. Ledger liga/babak idle cocok (`financialResidualMax` ~2,62e−11 hanya rounding floating point), tidak ada budget minus dalam strategi pasif ini. **Tidak** menyatakan bug akuntansi: ekonomi saat ini sengaja sederhana, tanpa biaya non-gaji dan belanja. Ini risiko akumulasi dana/kelebihan pendapatan dalam karier panjang; hitung belanja aktif, rasio terhadap harga pemain, biaya operasi sesuai tingkat, dan pengaruh promosi sebelum merumuskan. Jangan menghukum pemula dengan biaya kompleks.
- 4.394 dari 18.600 **round-selection checks** pada karier tanpa rekrut/renewal memilih non-kiper di slot 1 (termasuk babak idle), bukan 4.394 laga gagal. Jalur cepat tidak memvalidasi role kiper dengan cara engine penuh. Ini memperkuat pentingnya menanganinya tanpa mengklaim frekuensi crash pengguna.
- 6 pilot karier harian: semua tamat musim; tidak ada dismissal, 1 tawaran klub dari skenario 0%, terlalu kecil untuk mengevaluasi tenure CIES. Uji manajer dengan performa buruk/baik, banyak musim dan kebijakan pindah klub terpisah.
- Rating 200 laga default: 37 dari 6.388 rating berada di 10.0; 60 selisih jumlah gol skor vs catatan goals pemain mentah (sebagian mungkin own goal, game memiliki flag ownGoal, belum klasifikasi semua kejadian). Jangan menyimpulkan seluruh selisih adalah bug. Probe singkat di bawah memastikan **satu bug terpisah** terkait menit bermain.
- Probe psikologi menunjukkan pengali physical/blunder berubah sesuai energy/confidence/pressure dan tetap terbatas (lihat JSON). Skala internal, tidak ada angka psikologi dunia nyata yang sepadan; tidak menyimpulkan validasi empiris.

## Kasus tepi yang terverifikasi

| Prioritas | Bukti / reproduksi | Rekomendasi untuk tahap berikutnya |
|---|---|---|
| P0 | Semua kiper natural tim user dibuat cedera; `effectiveLineup` memilih DM untuk slot kiper, `buildMatchTeams` memberi role GK tanpa refleks/penempatan/tangkapan. `createSimulation` menolak state. | Kiper darurat dengan atribut kiper sintetis yang valid atau fallback lineup yang jelas; test semua kiper absen, pensiun/expires, juga jalur AI. |
| P0 | State buatan pemain masuk menit 85, mencetak 1 gol. `matchRatings` melewati semua pemain <10 menit, report/record season pun dari rating. Gol pemain hilang. | Pisahkan pencatatan penampilan, gol/assist dan energi dari syarat minimum rating. Pertahankan ambang rating jika diinginkan. |
| P0 | 20 laga pengulangan: 40/40 tim punya >3 kesempatan substitusi di luar jeda, maksimal 5 kesempatan/5 pemain. IFAB kompetisi 5 pergantian membatasi 3 kesempatan normal, jeda dikecualikan. | Hitung window, grup penggantian, aturan ekstra waktu dan pengecualian kompetisi fiktif; jika mempertahankan penyederhanaan, dokumentasikan sebagai keputusan desain, tidak disebut IFAB sempurna. |
| P0 | `startSentOff` (test hook) 5 pemain: validasi melaporkan tim hanya 6; period tetap first saat step. Belum direproduksi organik pada 1.040 laga. | Definisikan hasil penghentian/forfeit yang konsisten untuk liga dan UI; uji kondisi tepi, jangan hanya mengandalkan invariant. |
| P0 | Hari absen ditulis sebagai 'pekan' tetapi decrement per babak termasuk babak tanpa laga user; uji kalender dan karier menunjukkan lama aktual berbeda jauh. | Pisahkan tanggal pulih dan jumlah laga skors; tes piala/idle round, tunda musim dan kompensasi off-season. |
| P1 | Baseline dan simulasi cepat beda distribusi; gaya identik gol 1,98 sedangkan gaya beda 2,66–2,69. | Eksperimen matching quality/style/venue, set piece dan shot quality; lakukan kalibrasi bertahap tanpa mengubah arsitektur. |

## Peta penilaian 17 domain

Status **pilot** = ada bukti angka pada sebagian metrik, **deviasi** = perbedaan empiris/aturan perlu ditindaklanjuti, **gap data** = tidak layak menilai kesesuaian dunia nyata. Status tidak berarti semua subtes terlewati.

| ID | Domain | Status dan keputusan |
|---|---|---|
| A01 | Aturan | Deviasi window dan <7 pemain (forced); 5 subs dan validasi state akhir normal baik. |
| A02 | Hasil | Pilot; baseline sesuai target lama, mirror rendah; efek venue/gaya perlu dipisah. |
| A03 | Serangan | Pilot; shots dan konversi dekat, akurasi tepat sasaran tinggi; lokasi/xG belum ada. |
| A04 | Operan/duel | Deviasi jumlah operan; definisi tempo/timing, takel, pressing belum setara. |
| A05 | Taktik | Pilot trade-off; gaya berbeda dan pressing memengaruhi peluang, belum uji seluruh template/lawan. |
| A06 | Fisik | Pilot; pemulihan 60% normal cukup, 100% memberi trade-off; ketahanan jadwal padat perlu lebih banyak seed. |
| A07 | Cedera | Deviasi unit absen; incidence beda definisi, training exposure jam belum tersedia. |
| A08 | Kalender | Format liga, poin dan promosi valid pada 300 musim; skors, jeda dan piala masih diuji lanjut. |
| A09 | Latihan | Pilot perkembangan fokus umur/intensitas/starter; fokus per atribut belum dibanding data riil. |
| A10 | Usia | Pilot kurva usia, regenerasi, aging; pensiun 37 keras, posisi dan data nyata kurang. |
| A11 | Kontrak | Deviasi usia kurang berpengaruh; biaya/perpanjangan tercatat, tanggal kontrak baru belum sepadan. |
| A12 | Transfer | 12 tes beli-jual tidak profit instan; distribusi biaya, free agent, pinjaman, perilaku aktif belum diuji. |
| A13 | Keuangan | Ledger valid, potensi akumulasi anggaran pasif; pembanding rasio per kasta belum ada. |
| A14 | Manajer | 6 pilot, terlalu kecil untuk tenure; gap data/strategi. |
| A15 | Individu | Bug gol/assist penampilan pendek; rekonsiliasi own-goal dan rating posisi belum lengkap. |
| A16 | Psikologi | Probe fungsi terbatas; tidak ada padanan empiris confidence/stat psikologi. |
| A17 | Konsistensi | Deviasi quick vs full, kiper darurat dan long-run; 300 musim dan save/load ringkas valid. |

## Sumber pembanding tambahan

Kerangka tahap 1 (PR #5) menyimpan register 21 sumber. Tambahan/rujukan langsung yang dipakai di sini:
- [openfootball/football.json](https://github.com/openfootball/football.json) (public domain, path dan blob SHA per musim dalam JSON).
- [Premier League 2024/25 season trends](https://www.premierleague.com/en/news/4322001), total gol.
- [Premier League 2024/25: formation/passing trends](https://www.premierleague.com/en/news/4323030), 893 operan/laga.
- [PL 2025/26 first 11 matchweeks completed passes](https://www.premierleague.com/en/news/4461793/what-are-the-biggest-trends-from-202526-so-far), completed passes yang berbeda pembagi; hanya estimasi arah akurasi.
- [All Football 2024/25: league corners, cards, shots and fouls](https://m.dongqiudi.com/en/stats/corners/22563), 380 laga. Provider lain berbeda definisi tembakan/kartu; gunakan sebagai indikasi, bukan akurasi mutlak.
- [IFAB pemain dan kesempatan pergantian](https://www.theifab.com/laws/latest/the-players/).
- [López-Valenciano dkk., meta-analysis insidensi cedera](https://pmc.ncbi.nlm.nih.gov/articles/PMC9929604/).
- [Studi Bundesliga dari media](https://pmc.ncbi.nlm.nih.gov/articles/PMC9982794/), [UEFA ECIS hamstring](https://bjsm.bmj.com/content/57/5/292), [ECIS waktu absen diagnosis spesifik](https://bjsm.bmj.com/content/54/7/421).
- [FIFA GTR 2025](https://inside.fifa.com/transfer-system/transfer-reports?tab=Men%27s+global+transfer+report+2025), [PDF salinan bagian kontrak fig.15–16](https://cdn.fifa.sportsagentinstitute.com/wp-content/uploads/2026/02/26175053/Global-Transfer-Report-2025-1.pdf#page=18).
- [Dendir, kurva usia](https://journals.sagepub.com/doi/10.3233/JSA-160021); [CIES Snapshot tenure](https://football-observatory.com/IMG/sites/b5wp/2024/wp501/en/).

## Usulan urutan kerja Tahap 3

1. PR perbaikan bug integritas/aturan (latihan kondisi 60% jangan diubah), test kasus tepi. Putuskan eksplisit jika kompetisi fiktif mempertahankan aturan pergantian lebih longgar.
2. Perbaiki kalender absen dan skors yang bergantung tanggal/fixture, migrasi state lama, uji klub padat/idle.
3. Kalibrasi quick vs full, kontrol style dan keunggulan kandang, uji juga 20–30 seed roster validasi holdout, cek distribusi per kasta.
4. Kalibrasi kejadian pertandingan: fokus pojok/foul, pola peluang dan proses build-up. Ukur konsekuensi pada durasi dan kenyamanan, jangan menambah volume event 4× tanpa eksperimen.
5. Ekonomi & kontrak, usia, regenerasi, model cedera yang lebih proporsional; uji karier aktif vs pasif. Detail hasil dan alasan dapat dilipat pada UI sesuai tujuan UX.

Tahap ini hanya rekomendasi. Tidak ada perubahan kode runtime maupun merge otomatis.
