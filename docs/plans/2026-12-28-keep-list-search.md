# Pencarian tetap ada setelah halaman ubah (ponsel)

Status 28 Des: selesai di branch `fix/keep-list-search`, menunggu push dan PR. Asal: temuan U2b di `2026-11-23-unit-tests.md` ("Penutup"). Keputusan user 28 Des: diperbaiki sebelum task Cypress (24 Nov).

## Context

| Klaim | Bukti | Putusan |
|---|---|---|
| Pencarian, filter, dan urutan hidup di URL daftar | `use-list-query.ts:44-57` | terbukti |
| Link baris tidak membawanya | `transaction-groups.tsx`: `href={/transactions/${id}/edit}` | terbukti |
| Semua jalan keluar halaman ubah menuju `/transactions` polos | `edit-transaction-screen.tsx:50` (Simpan), `:63` (Hapus), `:78` (tidak ditemukan), `[id]/edit/page.tsx:20` ("‹ Transaksi") | terbukti; U2b hanya menyebut Hapus |
| Terlihat oleh pengguna | browser 390 terang, build production kode `develop`: dari `?q=Bug fix klien` (1 baris), "‹ Transaksi" dan Hapus mendarat di `/transactions`, kotak cari kosong, 20 baris, fokus di `body` | terbukti |
| Desktop tidak terkena | formulirnya dialog; URL tidak berubah | menurut kode |
| Baris di dashboard memakai komponen yang sama | `recent-transactions.tsx:82` (`TransactionRow`) | terbukti; tidak punya query, jadi link-nya tidak boleh berubah |

## Rancangan

Query daftar ikut di URL halaman ubah (`/transactions/{id}/edit?q=kopi`), dan halaman ubah kembali ke daftar dengan query itu.

- Dipilih karena sama dengan prinsip yang ada (query hidup di URL): tahan muat ulang, dan baris dari dashboard otomatis kembali ke daftar tanpa filter.
- Ditolak: `router.back()` (salah tujuan bila halaman ubah dibuka langsung) dan menyimpan URL terakhir di Redux (hilang saat muat ulang; edit dari dashboard akan kembali ke pencarian lama).
- Query dibaca dengan `parseListQuery` dan ditulis dengan `toSearchParams`, jadi nilai rusak dan parameter asing dibuang.

| File | Perubahan |
|---|---|
| `list-query-url.ts` | `listHref(query)`, `editHref(id, query?)` |
| `use-list-href.ts` (baru) | `useListHref()`: daftar yang disebut URL halaman ini |
| `transaction-groups.tsx`, `transaction-list.tsx` | query diteruskan ke link baris |
| `edit-transaction-screen.tsx` | Simpan, Hapus, dan link "Kembali ke transaksi" memakai `useListHref()` |
| `edit-back-link.tsx` (baru), `[id]/edit/page.tsx` | "‹ Transaksi" dengan query, di dalam `<Suspense>` (fallback: link polos) |
| `AGENTS.md` | satu kalimat di "Transactions list" |
| Tidak berubah | halaman tambah: sesudah menambah, daftar tetap tanpa filter, karena transaksi baru bisa tidak cocok dengan pencarian. Link di dashboard dan tab Transaksi juga tetap |

Akibat yang disengaja: transaksi yang diubah sampai tidak cocok lagi dengan pencarian hilang dari daftar itu, sama seperti di desktop.

## Test

| # | Test | Label |
|---|---|---|
| T1 | `listHref`/`editHref`: dengan query, dan polos untuk nilai bawaan | merah (belum ada) |
| T2 | daftar ponsel di `?q=…&type=expense`: link baris membawa query | merah |
| T3 | halaman ubah dengan query: Simpan → daftar dengan query | merah |
| T4 | sama, Hapus | merah |
| T5 | sama, link "Kembali ke transaksi"; parameter asing dibuang | merah |
| T6 | `EditBackLink` membawa query; polos tanpa query | merah (belum ada) |
| T7 | link dashboard polos (`recent-transactions.test.tsx:164`) dan jalan keluar tanpa query (test yang ada) | penjaga; mutasi: `editHref` selalu menambah query |

## Verifikasi (aturan ditulis sebelum menjalankan)

- typecheck, eslint, prettier, dan `npm run test:coverage` exit 0; 0 `console.error`. Hanya timeout test grafik → ulang sekali dengan log baru.
- Browser, build production, akun demo, `k-flow.sh`: Simpan, "‹ Transaksi", Hapus + Urungkan × 390 terang dan gelap = 6. Lulus bila URL, kotak cari, dan jumlah baris cocok dengan pencarian, dan fokus tidak di `body` setelah Hapus dan setelah Urungkan. Gagal → penyebab dicari, tanpa commit.
- Prefetch (`k-prefetch.sh`): jumlah permintaan halaman ubah sebelum dan sesudah mencari dicatat; sebelum perbaikan 4 dan 4 (4 kB). Lebih dari dua kali lipat → dilaporkan ke user.
- axe di halaman ubah dan daftar, 390 terang: 0 pelanggaran.
- 1024/1440 tidak dicek ulang untuk alur ini: desktop memakai dialog. Satu cek 1440 bahwa klik baris dashboard dan daftar tetap berjalan.

### Hasil (28 Des)

| Cek | Hasil |
|---|---|
| Test sebelum perbaikan | 7 test merah dan `edit-back-link.test.tsx` tidak bisa jalan (filenya belum ada); 61 test lain hijau |
| Cek mutasi | 10 dari 10 mutasi tertangkap, 5 kontrol hijau: tiap jalan keluar, kedua bentuk daftar, parameter asing, dan tiga penjaga T7 |
| Cek statis | `npm run typecheck`, `npm run lint`, `npm run format:check` exit 0 |
| `npm run test:coverage` | run 1 exit 1: hanya dua timeout 20 s test grafik yang sudah dikenal (CategoryBreakdown, MonthlyTrend). Run 2 exit 0: 132 suite, 1.467 test, 0 `console.error`; coverage 92,98 / 93,78 / 96,11 / 93,36 |
| Alur browser, 390 terang dan gelap | 6 dari 6 lulus: URL `?q=Bug+fix+klien`, kotak cari terisi, 1 baris. Setelah Hapus: 0 baris, fokus di "Hapus filter". Setelah Urungkan: fokus di baris yang kembali |
| Daftar 20 baris (`?type=expense&sort=amount`), tambahan | hapus baris ke-2: filter dan urutan tetap, fokus di baris penggantinya |
| Prefetch halaman ubah | 5 permintaan, 4 kB, sebelum dan sesudah mencari (sebelum perbaikan 4 dan 4 kB) |
| axe, 390 terang | daftar dan halaman ubah: 0 pelanggaran |
| 1440 | klik baris di dashboard dan di daftar membuka dialog; URL tetap |

Tidak berubah: setelah Simpan dan "‹ Transaksi", fokus ada di `body`, sama seperti sebelum perbaikan untuk "‹ Transaksi". Di luar cakupan perbaikan ini.

## Catatan perbaikan

- **28 Des:** percobaan reproduksi pertama berjalan tanpa login, karena skripnya mencari tombol "Coba akun demo", padahal di `/login` namanya "Masuk dengan akun demo". Hasilnya tidak dipakai; skrip kini berhenti bila mendarat di `/login`. Nama yang sama juga salah di langkah uji 5 pada deskripsi PR #40.
- **28 Des:** skrip alur mencari tombol "Simpan", padahal di halaman ubah namanya "Simpan perubahan". Akibatnya alur Simpan tidak direproduksi di browser sebelum perbaikan; buktinya hanya kode dan T3 yang merah. Sesudah perbaikan alur itu dicek di browser.
