# Menejer Bola — Riset UX dan arah produk

Tanggal: 19 Desember 2026. Status: catatan riset dan arah yang disepakati (dua nilai inti); roadmap adalah usulan, bukan implementasi. Pendamping [Dokumen Arah Pengembangan](dokumen-arah-game.md) dan [Acuan realisme sistem](acuan-realisme-sepak-bola.md).

## 1. Dua nilai inti

1. **Ramah pemula:** mampu memilih skuad, taktik sederhana, latihan dan memainkan laga tanpa harus memahami seluruh angka.
2. **Kompetitif dan detail:** pemain berpengalaman dapat mengoptimalkan taktik, peran, skema, kondisi, pengembangan skuad, transfer dan menguji keputusan. Kompetitif di sini berarti kedalaman strategi dan hasil yang adil, tidak berarti wajib multiplayer.

Posisi yang ingin dicapai: **mudah dimainkan, sulit dikuasai**. Satu engine dan aturan yang sama untuk semua pemain; bukan versi mudah yang menghapus sistem. Detail yang sudah ada dipertahankan, tetapi dilipat secara default jika tidak diperlukan untuk keputusan saat ini. Permainan fiktif, single-player di browser, tanpa mewajibkan server maupun API berbayar, sesuai batasan proyek.

## 2. Perbandingan kompetitor

| Game | Bukti dan arah yang relevan | Peluang yang dapat diuji |
| --- | --- | --- |
| Football Manager 27 | Interface/navigasi yang lebih jelas; pemahaman hubungan latihan dan efektivitas taktik; pengurangan hambatan lanjut hari. Review PC Gamer tetap mengkritik kepadatan sejumlah tampilan pertandingan. [U1–U4] | Menawarkan kedalaman yang terjangkau tanpa meniru visual ataupun aset FM. |
| Top Eleven 2027 | Taktik/analitik laga lebih mendalam. Play Store menampilkan 100 juta lebih unduhan kumulatif; terdapat mekanisme pemulihan dengan waktu nyata/booster. [U5–U7] | Siklus karier cepat sesuai waktu pemain, keputusan lebih berharga daripada keharusan menunggu waktu nyata. |
| Soccer Manager 2027 | Perombakan taktik dan prioritas klub; Play Store menunjukkan 10 juta lebih unduhan kumulatif pada aplikasi terkait. [U8–U10] | Menyajikan keputusan klub secara terarah, dengan prioritas yang dapat dimengerti, tanpa menambah beban menu. |
| Online Soccer Manager | Akses sederhana dan jadwal pertandingan harian; 50 juta lebih unduhan kumulatif menurut Play Store. [U11–U12] | Menggabungkan kemudahan memulai dengan kendali simulasi dan analisis taktik yang lebih terperinci. |

Angka unduhan adalah kategori kumulatif toko aplikasi, **bukan** MAU, jumlah pemain sekarang, atau pangsa pasar. Perbandingan adalah pembacaan fitur dan arah yang dipublikasikan, bukan pengujian langsung seluruh permainan. Celah pasar merupakan hipotesis; belum diverifikasi lewat wawancara, retensi atau data pemain Menejer Bola.

## 3. Prinsip UX: detail tersedia saat dibutuhkan

- **Ringkas:** tindakan utama yang sesuai konteks (lanjut hari, siapkan laga, mainkan laga); formasi dan kondisi inti; peringatan yang benar-benar memengaruhi keputusan.
- **Detail:** buka bagian statistik teknis dan psikologis, peran/tugas, alasan saran, parameter latihan, histori, taktik/skema rinci. Label jelas; tidak menyembunyikan indikator cedera, larangan bermain, atau konsekuensi penting.
- Ingat pilihan buka/tutup panel; gunakan label Indonesia/Inggris konsisten; layar kecil 390 px tetap dapat digunakan.
- Pemain pemula dapat memilih template; pemain lanjutan mengubah detail. Pilihan kompleks tidak menjadi syarat untuk pertandingan pertama, dan menyembunyikannya tidak mengubah penghitungan.
- Beri umpan balik berbasis peristiwa nyata yang dicatat engine. Saran harus menerangkan sebab dan ketidakpastian, bukan mengarang alasan kekalahan.
- Perlihatkan biaya-manfaat strategi. Tidak ada satu formasi, latihan atau skema yang unggul pada semua lawan.

Prinsip ini sejalan dengan progressive disclosure [U13]. Jangan membuat dua engine, menghapus statistik, atau menyalin interface/aset kompetitor.

## 4. Roadmap usulan (urut, bukan persetujuan seluruh fitur)

| Prioritas | Pekerjaan | Hasil yang hendak divalidasi |
| --- | --- | --- |
| P0 | Rapikan tampilan ringkas dan panel lipat, utamanya pada ponsel. | Selesaikan satu pertandingan tanpa harus membuka detail. |
| P0 | Audit angka engine, karier, cedera, pemulihan, ekonomi dan keseimbangan. | Keputusan punya konsekuensi wajar; tidak ada strategi eksploitatif. Gunakan dokumen acuan realisme. |
| P1 | Analisis setelah laga dan alasan saran berbasis event. | Pemain memahami keputusan dan dapat memperbaikinya. |
| P1 | Tingkatkan laboratorium taktik/skema yang sudah ada, perbandingan berulang dan kondisi terkendali. | Pemain mahir bisa menguji klaim, bukan sekadar mengandalkan satu kemenangan. |
| P1 | Tutorial kontekstual/opsional. | Belajar dengan bermain; bantuan hilang ketika tidak diperlukan. |
| P2 | Tantangan opsional / berbagi rancangan taktik jika berguna. | Kompetisi strategi tanpa memerlukan server realtime. |

Tunda grafis 3D, lisensi nama asli, multiplayer realtime dan fitur besar yang tidak menyelesaikan masalah inti. Hindari biaya atau perubahan lingkup tanpa persetujuan pengguna.

## 5. Validasi yang disarankan

Uji awal 5–10 pemain pemula dan beberapa pemain berpengalaman, tanpa pengarahan saat tugas pertama: buat karier, pilih susunan, mainkan satu laga, temukan alasan hasil, buka detail taktik. Catat waktu, kesalahan, tugas gagal, pertanyaan bantuan; lakukan lagi setelah perubahan. Jangan menetapkan kelulusan produk sebelum baseline aktual diketahui. Bandingkan pilihan pemula dan pemain mahir dengan engine yang sama. Untuk kedalaman, ukur variasi taktik efektif, respons lawan, trade-off skor/risiko, dan performa berulang.

## Sumber

- U1 — Sports Interactive, [FM27: interface dan navigasi](https://www.footballmanager.com/fm27/features/fm27-clearer-interface-smoother-navigation).
- U2 — Sports Interactive, [FM27: latihan dan efektivitas taktik](https://www.footballmanager.com/fm27/features/fm27-training-and-tactical-effectiveness).
- U3 — Sports Interactive, [FM27: dunia dan alur karier](https://www.footballmanager.com/fm27/features/deeper-more-immersive-world).
- U4 — PC Gamer, [ulasan FM27](https://www.pcgamer.com/games/sports/football-manager-27-review/).
- U5 — Nordeus, [Top Eleven 2027](https://nordeus.com/press-releases/topeleven2027/).
- U6 — Google Play, [Top Eleven](https://play.google.com/store/apps/details?gl=ID&id=eu.nordeus.topeleven.android).
- U7 — Nordeus, [pemulihan selepas pertandingan](https://nordeus.helpshift.com/hc/en/3-top-eleven-be-a-soccer-manager/faq/666-how-much-time-my-players-need-to-rest-after-a-match/).
- U8 — Google Play, [Soccer Manager](https://play.google.com/store/apps/details?id=com.invinciblesstudioltd.soccermanager2025).
- U9 — Invincibles Studio, [SM27 Club Focuses](https://invinciblesstudio.com/soccer-manager-2027-club-focuses-deep-dive/).
- U10 — Invincibles Studio, [SM27 open beta](https://invinciblesstudio.com/soccer-manager-2027-open-beta-now-available/).
- U11 — Google Play, [OSM](https://play.google.com/store/apps/details?hl=en-US&id=com.gamebasics.osm).
- U12 — [Online Soccer Manager](https://www.onlinesoccermanager.com/home).
- U13 — Nielsen Norman Group, [Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/).
