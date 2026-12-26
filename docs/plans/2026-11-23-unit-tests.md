# Plan 23 Nov 2026 (dikerjakan mulai 21 Des): unit/component test, celah coverage, dua temuan C3

Status 26 Des: plan ditulis ulang dalam format baru setelah review (lihat Catatan perbaikan). U0 selesai: timeout grafik bukan karena coverage. U1 selesai: penyebab fokus jatuh ke `body` terbukti, dan rancangan dipilih user. U2 selesai: U2a (tagihan), U2b (transaksi), dan U2c (celah 1–2 frame; U2c-0 investigasi, U2c-1 test dan kode, U2c-2 cek browser 48/48 lulus) di commit `fix(transactions): move the focus once the lists are back`. Branch `test/unit-test-gaps` belum di-push. Berikutnya U3 (Keluar = muat ulang penuh): rinciannya belum ditulis. Sesi berikutnya menulis rincian U3, lalu Cek plan, lalu menunggu "lanjut".

Format: klaim di Context memakai tabel dengan kolom bukti; hanya langkah berikutnya (dan langkah investigasi) ditulis detail; langkah lain dirinci setelah langkah sebelumnya selesai, lalu di-review bersama laporannya.

## Context
Jadwal 23 Nov: "Unit/component test: format Rupiah, kalkulasi budget dan cicilan, custom hooks, komponen utama → logika kritis tercakup test". Sebagian besar sudah tercakup sejak task fitur, jadi task ini dimulai dari gap check, bukan menulis ulang.

### Gap check 21 Des
Full jest dengan coverage, `collectCoverageFrom` = `app`, `components`, `features`, `lib`, `schemas`, `db` tanpa test dan migrasi, provider bawaan (babel/istanbul). Bukti: scratchpad sesi 21 Des `280984001002/scratchpad/cov-run.log` dan `cov/coverage-summary.json`.

| Klaim | Bukti |
|---|---|
| Total: statements 90,52% (4.059/4.484), branches 89,64%, functions 92,2%, lines 91,01% | `coverage-summary.json` › `total` |
| 1.350 test, 1.347 lulus, 3 gagal, waktu 96 s | `cov-run.log`: "Tests: 3 failed, 1347 passed, 1350 total" |
| Ketiga yang gagal adalah test grafik, "Exceeded timeout of 20000 ms" (`CHART_LOAD_TIMEOUT`), bukan assertion; file-nya 31–33 s | `cov-run.log`: FAIL `monthly-trend-loading` (31,5 s), `category-breakdown` (33,0 s), `monthly-trend` (33,0 s) |
| Penyebab timeout = instrumentasi coverage | **Tidak terbukti (U0):** run pertama hari itu, **tanpa** coverage (N1), juga timeout (20,9 s); lima run berikutnya, dengan dan tanpa coverage, semuanya 1,2–2,3 s. Putusan menurut aturan U0: "dekat batas walau tanpa coverage". |
| Run pertama dalam satu kondisi (cache dingin) yang lambat | **BELUM TERBUKTI.** Hanya dua titik data: N1 hari ini dan gap check kemarin (run coverage pertama). → bahan U6 |

### Per file (S / B / F / L %, dari `coverage-summary.json`)
| File | Jenis | Bukti jenis | Coverage | Putusan |
|---|---|---|---|---|
| `lib/money.ts` | logika | — | 100 / 100 / 100 / 100 | sudah tercakup; batas per file (U6) |
| `features/budgets/budget-status.ts` | logika | — | 100 / 100 / 100 / 100 | sama |
| `features/bills/bill-schedule.ts` | logika | — | 98,7 / 90,9 / 100 / 98,4 | sama |
| `features/bills/bill-overview.ts` | logika | — | 98,1 / 91,7 / 100 / 98,0 | sama |
| `features/transactions/periods.ts` | logika | — | 98,3 / **74,5** / 100 / 97,9 | test (U4–U5): label "Sejak …"/"Sampai …" (`periods.ts:86-87`) |
| `lib/date.ts` | logika | — | 100 / **69,2** / 100 / 100 | cabang yang belum tercakup hanya default destrukturisasi `year = 0` (`date.ts:51`, `:61`) → kemungkinan "bukan perilaku"; diputuskan di U4 |
| `lib/query-client.ts` | logika | — | 90 / 92,3 / 83,3 / 88,9 | U4 |
| `features/auth/components/sign-in-options-from-url.tsx` | klien | `:1` `"use client"` | 0 | test (U5) |
| `features/auth/components/user-card.tsx` | **Server Component** | `:15` `export async function`, `:16` `await requireUser()` | 0 | Cypress (24 Nov) |
| `features/auth/components/redirect-if-signed-in.tsx` | **Server Component** | `:5` `export async function` | 0 | Cypress (24 Nov) |
| `lib/auth-demo-plugin.ts`, `lib/auth.ts` | server | Jest tidak bisa memuat better-auth (ESM, AGENTS.md) | 0 | Cypress (sign-in demo dari ujung ke ujung) |
| `budget-dialogs.tsx` | klien | — | B **65,6** | U4: cabang error/tepi |
| `pay-bill-dialog.tsx` | klien | — | B **68,2** | U4 |
| `transaction-dialogs.tsx` | klien | — | B **64,3** | U4 |
| `delete-transaction-dialog.tsx` | klien | — | B **66,7** | U4 |
| `bill-dialogs.tsx` | klien | — | B 75 | U4 |
| `use-update-transaction.ts` / `use-delete-transaction.ts` | hook | — | B 62,5 / 66,7 | U4 |
| Server Component pembungkus: `*-section.tsx`, `app/**/page.tsx`, `app/layout.tsx`, `app/(app)/layout.tsx` | server | pola file (dicek per file di U4) | 0 | Cypress |
| `db/index.ts` | **kode app** (koneksi database) | diimpor route handler, mis. `app/api/bills/route.ts:1` | 0 | tetap dihitung; lihat U6 |
| `app/dev/ui/*`, `db/seed.ts`, `db/load-env.ts`, `db/migrations/**` | bukan kode app | dev page dihapus sebelum v1.0; seed dan load-env hanya script | — | dikecualikan (U6) |

### Dua temuan C3 rilis v0.3
Production 20 Des, dipindah ke task ini atas keputusan user 21 Des (`docs/plans/2026-11-22-v0.3-release.md` › C3).

| Temuan | Penyebab menurut kode | Status |
|---|---|---|
| 1a. Bayar tagihan → Urungkan: fokus jatuh ke `body` | `useFocusAfterPayment` menaruh fokus di nama tagihan di "Sudah dibayar" (`dibayar-{id}`, `bills.tsx:62`). F8 → Urungkan → `restoreFocus` (`toast.tsx:96-100`) mengembalikan fokus ke elemen itu, yang **masih ada**. Undo menghapus transaksinya (`use-pay-bill.ts:29-45`); setelah `refetchAfterChange` tagihan kembali belum dibayar, dan `dibayar-{id}` hilang bersama fokusnya. | **Terbukti (U1)**, keyboard dan mouse |
| 1b. Hapus di hasil cari yang hanya berisi satu baris → Urungkan: fokus ke `body` | Setelah hapus, `useFocusAfterDelete` (`lib/use-focus-after-delete.ts:101-112`) memindahkan fokus ke kontrol pertama daftar (aksi empty state) atau `#konten`. Itu menjadi `returnFocusTo`. Urungkan → restore optimistik (`use-create-transaction.ts:33-53`) mengisi daftar lagi, dan empty state berikut fokusnya hilang. | **Terbukti (U1)**: hilang 26 ms setelah fokus kembali |
| 1c. **Baru (U1):** sama dengan 1b, tapi transaksinya pembayaran tagihan | Restore lewat `useRestoreBillPayment` (tidak optimistik): empty state hilang saat baris dengan id server tampil setelah refetch. | **Terbukti (U1)** |
| 2. Setelah Keluar, halaman app terakhir tetap di DOM dalam keadaan tersembunyi (`<Activity>`), termasuk nama "Akun Demo" dan email; tidak ada nominal | `SignOutButton` berpindah di sisi klien: `router.replace("/")` + `router.refresh()` (`sign-out-button.tsx:38-40`), jadi pohon React tetap hidup. | Penyebab dari kode; isi DOM terlihat di C3 production |

## Keputusan (user, 21 Des)
- **Cakupan:** dua temuan C3; test untuk celah nyata di logika dan komponen klien; batas coverage di Jest supaya CI gagal bila coverage turun. Server Component diserahkan ke Cypress (24 Nov), tanpa test unit.
- **Keluar = muat ulang penuh:** setelah sign-out berhasil, `/` dibuka dengan navigasi browser penuh (`window.location.replace("/")`), sehingga React, Redux, cache query, dan semua halaman tersembunyi dibuang.
- **Fokus setelah Urungkan = ke yang kembali** (bila penyebabnya terbukti): ke tombol Bayar tagihan itu (`bayar-{id}`) atau ke baris transaksi yang dipulihkan. Rancangan rincinya ditulis setelah U1; bila hasil U1 menuntut rancangan lain, user memilih lagi.

- **Fokus setelah Urungkan (setelah U1):** fokus dipindah ke barang yang kembali **hanya bila fokus sudah jatuh ke `body`**. Alur yang sekarang benar tidak berubah.

## Tujuan dan batasan
- Tujuan: tidak ada Urungkan yang meninggalkan fokus di `body`; tidak ada data akun di DOM setelah Keluar; setiap celah nyata punya test yang membuktikan perilaku, bukan sekadar menjalankan baris; CI menjaga coverage, termasuk logika kritis per file.
- Bukan tujuan: 100% coverage; test unit untuk Server Component; test untuk better-auth di Jest; mengubah rancangan F8 atau `useFocusAfterDelete` di luar yang dibutuhkan perbaikan.
- Gagal walau "jalan": test yang tetap lolos tanpa kode yang dijaganya (setiap test regresi diberi cek mutasi); batas coverage yang membuat CI gagal karena timeout, bukan karena coverage turun; angka yang dinaikkan dengan mengecualikan file app.

## Langkah dan commit
Berhenti dan lapor setelah setiap langkah; lanjut setelah "lanjut".

- [x] **U0. Plan + baseline timeout (detail).**
  1. Sebelum mengukur: `git status`, port 3100, proses node, `ListAgents`; agent-browser tertutup; tidak ada build atau jest lain. Beban CPU (`Win32_Processor LoadPercentage`) dicatat sebelum setiap run.
  2. Aturan keputusan, ditulis di sini sebelum run pertama:
     - Enam full jest bergantian: N, C, N, C, N, C. N = `npm test` tanpa coverage; C = sama dengan `--coverage` dan `collectCoverageFrom` dari gap check, tanpa mengubah `jest.config.mjs`. Perintah gap check tidak tercatat di `cov-run.log`, jadi cara memberi polanya (argumen CLI atau config sementara di scratchpad) **BELUM TERBUKTI**. Run C sah bila jumlah statements di `total` sama dengan gap check (4.484), karena penyebut ini tidak bergantung pada test yang lulus.
     - Setiap run: `--json --outputFile` ke scratchpad (satu file per run). Durasi per test ketiga file grafik diambil dari JSON itu.
     - **"Coverage memperlambat" terbukti** bila di ketiga run N semua test grafik lulus dengan durasi maksimum ≤ 10 s, **dan** di setidaknya 2 dari 3 run C ada test grafik yang gagal timeout atau > 15 s.
     - **"Dekat batas walau tanpa coverage"** bila ada run N dengan test grafik > 15 s atau gagal. Penyebabnya bukan coverage saja; dilaporkan, dan pilihan perbaikannya diputuskan bersama user di U6.
     - **Tidak tegas** untuk hasil lain: dilaporkan apa adanya, tanpa kesimpulan.
  3. Hasil (tabel per run: CPU, total waktu, durasi test grafik, lulus/gagal) dicatat di plan. Commit `docs: plan the unit test task` berisi plan ini + hasil U0.

  **Hasil U0 (21 Des, 19.21–19.31 WIB).**
  - Pemeriksaan awal: tidak ada sesi Kleingeld lain (`ListAgents`); tidak ada proses node; port 3100 kosong; Chrome yang berjalan adalah browser user (29 proses, tidak ada yang headless atau remote-debugging), bukan agent-browser; tidak ada build.
  - Run C memakai config pembungkus di scratchpad (`jest.coverage.config.mjs`: config proyek + pola `{app,components,features,lib,schemas,db}/**/*.{ts,tsx}`, tanpa `*.test.*` dan `db/migrations/**`). Pola ini cocok dengan 223 file gap check; satu-satunya selisih, `db/types.ts`, hanya berisi tipe.
  - Skrip: `u0-run.ps1` (satu run + CPU, memori bebas, jumlah proses node sebelum run, waktu, exit code) dan `u0-read.mjs` (membaca JSON hasil run). Log dan JSON per run: `u0-<run>.log` / `.json` / `.meta.txt` di scratchpad sesi `273577113526`.

  | Run | CPU sebelum | Total | Test | Test pertama tiap file grafik (trend / breakdown / loading) |
  |---|---|---|---|---|
  | N1 | 28% | 96 s | 1.349/1.350, **1 gagal** | 19,5 / 19,4 / **20,9 timeout** |
  | C1 | 38% | 90 s | 1.350/1.350 | 1,2 / 1,3 / 1,6 |
  | N2 | 42% | 62 s | 1.350/1.350 | 1,9 / 1,8 / 2,0 |
  | C2 | 35% | 84 s | 1.350/1.350 | 1,7 / 1,7 / 1,7 |
  | N3 | 34% | 77 s | 1.350/1.350 | 1,8 / 1,6 / 1,5 |
  | C3 | 37% | 96 s | 1.350/1.350 | 2,3 / 2,3 / 2,1 |

  - Ketiga run C sah: statements 4.059/4.484 (90,52%), branches 89,64%, functions 92,2%, lines 91,01%, identik dengan gap check.
  - **Putusan menurut aturan:** "coverage memperlambat" **tidak** terpenuhi (tidak ada run C yang gagal atau > 15 s). "Dekat batas walau tanpa coverage" **terpenuhi** oleh N1. Penyebab timeout bukan coverage.
  - Pengamatan, belum ditarik kesimpulan: hanya run pertama yang lambat. Di N1 semua test grafik pertama 19–21 s, sedangkan di run-run sesudahnya 1–2 s. Gap check kemarin juga run coverage pertama dan juga lambat (31–33 s per file). Dugaan: cache dingin (cache file OS atau cache transform Jest). Ini **BELUM TERBUKTI**, dan penting untuk U6 karena CI selalu mulai dengan cache dingin.
  - Coverage menambah waktu total: N2/N3 rata-rata 70 s, C1–C3 rata-rata 90 s (sekitar 29%). Untuk test grafik tidak ada pola yang tegas: di run C waktunya 1,2–2,3 s, di N2/N3 1,5–2,0 s.
  - Temuan untuk U7: AGENTS.md menulis Recharts "about 1 s alone, over 5 s in a full run right after a build". Run pertama hari ini, tanpa build, mencapai 19–21 s, jadi batas 20 s bisa terlampaui di run pertama.
- [x] **U1. Fokus setelah Urungkan: buktikan penyebab (detail; investigasi, tanpa perubahan kode).**
  1. `next dev`, agent-browser, 1440 terang. Probe mencatat `document.activeElement` setiap frame (tag, id, `data-focus-id`, `isConnected`) dari klik Urungkan sampai data selesai dimuat ulang. Setiap baris log mencatat keadaan yang diklaimnya (toast yang tampil, jumlah baris daftar).
  2. Alur: (a) bayar tagihan → F8 → Urungkan; (b) cari sampai daftar tinggal satu baris → hapus → F8 → Urungkan; pembanding: hapus di daftar biasa → Urungkan. (a) dan (b) juga lewat klik mouse pada Urungkan, karena fokus lalu berada di tombol toast yang ikut hilang.
  3. Urungkan lain dicek dengan cara yang sama: hapus budget, hapus tagihan, bayar dari kartu dashboard, hapus transaksi pembayaran tagihan (`useRestoreBillPayment`).
  4. Hasil: kapan fokus pindah, ke mana, dan kapan jatuh ke `body`, per alur. Penyebab yang terbukti dicatat di tabel C3 di atas.
  5. Rancangan perbaikan: pemilik state + tabel transisi. Tiga jebakan wajib ada di tabel:
     - id baris yang dipulihkan berganti dua kali (`optimistic-N` → id server setelah refetch, `use-create-transaction.ts:37-38`), jadi target fokus adalah id akhir dari server;
     - fokus tidak direbut bila pengguna sudah pindah selama menunggu server (hanya dipindah bila masih di `body` atau di elemen tempat `restoreFocus` menaruhnya);
     - barang yang dipulihkan bisa tidak tampil (halaman lain, sort/filter), jadi perlu fallback.
     Pemilik state ada di level fitur (pola `useFocusAfterPayment` / `useFocusAfterDelete`), bukan di `toast.tsx`, karena toast tidak tahu target fokusnya.
  6. User memilih bila rancangan berbeda dari keputusan di atas. Commit `docs: record the focus-after-undo cause`.

  **Hasil U1 (21 Des, `next dev` 16.4.6 Turbopack, agent-browser 0.39.4, 1440×900 terang, akun demo).**
  - Probe: `u1-probe-start.js` / `u1-probe-dump.js` di scratchpad sesi `273577113526`. Setiap frame dicatat `document.activeElement` dan `held`, yaitu elemen non-body terakhir yang memegang fokus, beserta `isConnected`-nya (`activeElement` tidak pernah menunjuk elemen yang sudah terlepas). Setiap baris juga mencatat teks toast, jumlah `bayar-*`/`dibayar-*`, jumlah dan id tiga baris pertama, dan apakah dialog terbuka. Log per alur: `u1-<alur>.log`.

  | Alur | Fokus sebelum Urungkan (`returnFocusTo`) | Setelah Urungkan | Hasil |
  |---|---|---|---|
  | (a) bayar di /bills → F8 → Enter | `dibayar-{id}` (nama tagihan di "Sudah dibayar") | f83: kembali ke `dibayar-{id}`, masih ada. f225: toast "Tagihan kembali belum dibayar". f240 (2,1 s setelah Enter): refetch selesai (`bayar` 0→1), elemen **DETACHED** | **`body`** |
  | (a) sama, klik mouse pada Urungkan | sama | klik memberi fokus ke tombol Urungkan; `restoreFocus` mengembalikannya ke `dibayar-{id}`; 0,6 s kemudian elemen itu DETACHED | **`body`** |
  | (b) cari sampai satu baris → hapus → F8 → Enter | "Hapus filter" (aksi empty state, fallback `useFocusAfterDelete`) | f82: kembali ke "Hapus filter". f84 (26 ms kemudian): baris optimistik muncul, empty state hilang, tombol DETACHED | **`body`** |
  | **(c) baru:** sama dengan (b), tapi transaksinya pembayaran tagihan (`useRestoreBillPayment`, tidak optimistik) | "Hapus filter" | f84: kembali ke "Hapus filter". f105 (0,3 s): baris dengan id server muncul, tombol DETACHED | **`body`** |
  | Pembanding: hapus di daftar penuh → F8 → Enter | baris berikutnya ("Nasi padang") | tetap di baris itu. Baris yang dipulihkan muncul sebagai `optimistic-1` (f86) lalu diganti id server `677aeb4f…` (f100, 0,2 s kemudian) | benar |
  | Hapus budget "Hiburan" → Urungkan | kartu berikutnya ("Makan") | tetap; budget kembali di tempatnya | benar |
  | Hapus tagihan "Paket data", satu-satunya di "Belum dibayar" → Urungkan | tagihan berikutnya ("Sewa kos") | tetap; bagian "Belum dibayar" kembali | benar |
  | Bayar dari kartu dashboard → Urungkan | judul kartu "Tagihan terdekat" | tetap | benar |

  - **Penyebab terbukti:** `restoreFocus` (`toast.tsx:96-100`) mengembalikan fokus ke elemen yang benar, dan elemen itu masih ada. Diagnosis C3 ("memfokuskan elemen yang sudah hilang") keliru. Fokus hilang belakangan, karena Urungkan sendiri mengubah data sehingga elemen itu dihapus. Elemen itu memang hanya ada untuk keadaan setelah aksi: nama di "Sudah dibayar" ada karena tagihan sudah dibayar, empty state ada karena daftar kosong. Urungkan membalik keadaan itu, jadi tempat fokusnya ikut hilang. Alur yang benar adalah yang fokusnya ada di elemen yang tetap ada di kedua keadaan (baris atau kartu berikutnya, judul kartu).
  - Jebakan 1 terbukti di pembanding: `optimistic-N` diganti id server sekitar 0,2 s kemudian.
  - Belum dicek: 390 dan 1024 px, tema gelap, daftar transaksi di HP (infinite list) dan di dashboard ("Transaksi terakhir"). Semuanya masuk cek browser U2.

  **Rancangan perbaikan (dipilih user 21 Des: "hanya bila fokus hilang", bukan "selalu ke barang yang kembali").** Fokus hanya dipindah bila sudah hilang (ada di `body`) ketika barang yang kembali tampil. Dengan aturan ini, alur yang sekarang sudah benar tidak berubah, dan fokus tidak direbut bila pengguna sudah pindah selama menunggu server.
  - **Transaksi, (b) dan (c).** Pemilik state: `transaction-editor-slice` (UI state, hanya id), field baru `restoredId`. Pengisinya `onSuccess` restore di `useDeleteTransaction`, baik `useCreateTransaction` maupun `useRestoreBillPayment` (`createTransaction` mengembalikan `TransactionDto`, `requests.ts:10-14`, jadi id server tersedia). Hook baru di sebelah `use-focus-after-transaction-delete.ts`, dipakai oleh daftar yang sama.

    | # | Keadaan | Kejadian | Tindakan |
    |---|---|---|---|
    | T1 | `restoredId` null | restore berhasil, id X | `restoredId = X` |
    | T2 | `restoredId = X` | daftar menampilkan X dan fokus di `body` | fokus ke baris X (`data-focus-id`), lalu `restoredId = null` |
    | T3 | `restoredId = X` | daftar menampilkan X, fokus **tidak** di `body` | tidak pindah; `restoredId = null` |
    | T4 | `restoredId = X` | refetch selesai, X tidak tampil (halaman atau urutan lain) | bila fokus di `body`: kontrol pertama daftar, lalu `#konten`; `restoredId = null` |
    | T5 | restore gagal | rollback (empty state kembali) atau baris tidak pernah muncul | bila fokus di `body`: kontrol pertama daftar, lalu `#konten`; toast gagal tetap seperti sekarang |
    | T6 | daftar tersembunyi (`<Activity>`) | tampil lagi | T2–T4 dijalankan saat tampil, pola `useFocusAfterDelete` |
    | T7 | `restoredId = X`, X masih `optimistic-N` | — | menunggu id server; tidak memfokuskan baris optimistik (jebakan 1) |

  - **Tagihan, (a).** Pemilik state: `BillEditorProvider` (`bill-editor.tsx`), field baru `unpaid` (id tagihan). Pengisinya `onSuccess` undo di `usePayBill`. Hook baru dengan pola `useFocusAfterPayment`: tagihan tampil belum dibayar dan fokus di `body` → fokus ke `bayar-{id}`; fokus tidak di `body` → tidak pindah; undo gagal → `dibayar-{id}` masih ada dan fokus tetap; lalu `unpaid` dikosongkan. Di dashboard, fokus ada di judul kartu yang tidak hilang, jadi aturan "hanya bila di `body`" otomatis tidak berbuat apa-apa.
  - Tidak ada perubahan di `toast.tsx`: toast tidak tahu barang mana yang kembali.
  - Celah yang disengaja: di (b), antara baris optimistik muncul dan id server tiba (sekitar 0,2–2 s), fokus berada di `body`. Memfokuskan baris optimistik lalu memindahkannya lagi setelah id berganti menambah satu transisi dan satu remount; tidak kupilih kecuali user memintanya.
- [x] **U2. Fokus setelah Urungkan: perbaiki (detail; U2a, U2b, dan U2c selesai).** Selesai bila: setiap transisi punya test yang terlihat merah lalu hijau (cek mutasi), full jest hijau, dan di browser fokus **akhir** alur (a), (b), (c) beserta pembandingnya tidak di `body`. Fokus yang sementara di `body` hanya diterima di dua tempat: jendela optimistik (b) (celah yang disengaja, lihat rancangan U1), dan (b)/(c) di 390, karena di sana fokus sudah di `body` sebelum Urungkan (temuan U4).

  **Perubahan dari rancangan U1** (setelah membaca kodenya): penanda (`restored` / `unpaid`) baru diisi **setelah refetch selesai**, yaitu sesudah `await refetchAfterChange` di `onSettled`, bukan di `onSuccess`. Pada saat itu daftar sudah memuat id server, sehingga:
  - T7 (menunggu `optimistic-N` berganti) tidak perlu jadi transisi tersendiri;
  - T4 (barang tidak tampil) bisa diputuskan dengan satu kali melihat daftar, tanpa sinyal "fetch selesai" dari daftar.

  **U2-0. Cek alat (sebelum test).** Apakah jsdom memindahkan `document.activeElement` ke `body` ketika elemen yang fokus dihapus? Test regresi bergantung pada perilaku ini. **BELUM TERBUKTI**; dicek dengan satu test kecil yang dibuang setelahnya. Kalau jsdom tidak melakukannya, test akan memeriksa "fokus ada di barang yang kembali", bukan "fokus pernah di `body`", dan hal ini dilaporkan.

  **U2a. Tagihan, alur (a).** Commit `fix(bills): keep the focus when a payment is undone`.

  | Bagian | File | Perubahan |
  |---|---|---|
  | State | `features/bills/components/bill-editor.tsx` | `unpaid: string \| null`, `markUnpaid`, `clearUnpaid`; ikut di-reset `useResetOnHide` seperti `paid` |
  | Pemicu | `features/bills/api/use-pay-bill.ts` | `usePayBill({ onUndone })`. Variabel undo = `{ transactionId, billId }`. Di `onSettled` undo: `await refetchAfterChange`, lalu bila tidak ada error panggil `onUndone(billId)` |
  | Penerus | `pay-bill-dialog.tsx` + pemanggilnya (`bills.tsx`, `dashboard/components/bill-overview.tsx`) | prop `onUndone` dari `markUnpaid` milik provider halaman itu |
  | Fokus | `features/bills/components/use-focus-after-payment.ts` | efek kedua untuk `unpaid`. Hanya bila `document.activeElement` adalah `body` atau null: fokus ke `target(billId, bills)` (fungsi target yang sudah ada: `bayar-{id}` di /bills; Bayar atau judul kartu di dashboard), kalau tidak ada maka `#konten`. Lalu `clearUnpaid()` |

  | # | Keadaan → kejadian | Hasil | Test (file) |
  |---|---|---|---|
  | B1 | undo berhasil, refetch selesai, fokus di `body` | fokus ke `bayar-{id}` | regresi (a), **cek mutasi**: di `pay-bill-dialog.test.tsx`, yang merender `<Bills>` (`:148`) dan sudah menguji Urungkan bayar (`:370`); hide/show ada di `:547-551` |
  | B2 | sama, tapi fokus sudah di elemen lain | fokus tidak pindah; `unpaid` dikosongkan | sama |
  | B3 | undo gagal | `onUndone` tidak dipanggil; `dibayar-{id}` tetap dan fokus tetap; toast gagal seperti sekarang | sama |
  | B4 | dashboard: undo berhasil, fokus di judul kartu | tetap di judul (perilaku sekarang dijaga) | `bill-overview.test.tsx` |
  | B5 | halaman disembunyikan (`<Activity>`) lalu tampil | `unpaid` di-reset, fokus tidak dipindah saat tampil | test baru, dengan pola test hide/show di `pay-bill-dialog.test.tsx:543-553` (yang ada hanya menguji dialog tertutup) |

  **Hasil U2-0 (21 Des):** terbukti. Test sementara `lib/u2-0-jsdom-focus.test.tsx` (dihapus setelahnya): tombol memegang fokus, React menghapusnya, lalu `document.activeElement` menjadi `body`, sama seperti di browser. Test regresi bisa memeriksa perilaku ini apa adanya.

  **Hasil U2a (21 Des).**
  - Kode sesuai tabel di atas. Satu perbedaan dari rancangan: efek `unpaid` tidak memakai `requestAnimationFrame`. Tidak ada dialog modal yang membuat halaman `inert`. `onUndone` dipanggil setelah refetch, dan render yang dipicunya (lewat context ke `Bills`) sudah membaca data baru, karena `QueryObserver` memperbarui hasilnya secara sinkron dan hanya pemberitahuan ke listener yang ditunda. Bayar ter-commit di render yang sama.
  - Test baru (7):
    - `bill-queries.test.tsx`: `onUndone` dipanggil setelah daftar ditandai stale; tidak dipanggil saat undo gagal, lalu dipanggil setelah retry berhasil.
    - `pay-bill-dialog.test.tsx` › "focus after Urungkan": B1 ke Bayar; B2 fokus yang sudah pindah tetap; B3 undo gagal → fokus tetap di nama; B5 halaman disembunyikan lalu tampil → fokus tetap di nav.
    - `bill-overview.test.tsx`: B4, dashboard tetap di judul. API palsunya ditambah DELETE.
  - Sebelum perbaikan, merah: kedua test hook dan B1, ketiganya habis waktu menunggu `onUndone` atau fokus di Bayar. B2–B5 sudah hijau, karena menjaga perilaku sekarang.
  - Cek mutasi (cadangan `m-*.ts` di root scratchpad, setiap `cp` dicek dengan `cmp`, lalu dipulihkan dan dicek ulang dengan `cmp`):
    - penjaga `body` dimatikan → B2, B4, B5 merah;
    - `onUndone` tidak dipanggil → B1 + kedua test hook merah;
    - `onUndone` dipanggil **sebelum** refetch → hanya test hook "once the bills have been refetched" yang merah. B1 tetap hijau karena di jsdom API palsu langsung menjawab, jadi urutan ini hanya dijaga test hook.
  - typecheck exit 0; eslint `--max-warnings=0` exit 0; prettier merapikan dua file test, lalu `--check` lulus; full jest exit 0: 127 suite, 1.357 test, 62 s, tanpa `console.error` (`u2a-jest-1.log`).
  - Browser (`u2a-browser.sh` + `u2a-verdict.js`, probe U1; `next dev`, akun demo): bayar Paket data → F8 → Enter.
    - /bills di 390/1024/1440 × terang/gelap (6/6): fokus akhir di `bayar-…` "Bayar Paket data", `:focus-visible`, outline solid 2px, 0 baris `body` setelah data dimuat ulang. Log 1440 terang menunjukkan fokus pindah langsung dari `dibayar-…` ke `bayar-…` di frame yang sama (f116).
    - Dashboard (6/6): fokus tetap di judul `bill-dashboard` "Tagihan terdekat".
    - Screenshot yang dilihat: /bills 1440 terang, 1024 gelap, 390 gelap; dashboard 390 terang. Ring terlihat. Di dashboard 390, toast menutup isi kartu di bawah judul, tapi judulnya terlihat; ini perilaku sejak F4a, bukan dari perubahan ini.
  - axe (`agent-browser a11y`, axe-core 4.12.1): /bills dan /dashboard di 390/1440 × terang/gelap, **0 pelanggaran** di 8/8. Dashboard: 1 "incomplete" color-contrast (teks `aria-hidden` dan `tspan` grafik, butuh tinjauan manual), sudah ada sebelumnya.

  **U2b. Transaksi, alur (b) dan (c).** Commit `fix(transactions): keep the focus when a delete is undone`.

  | Bagian | File | Perubahan |
  |---|---|---|
  | State | `lib/store/transaction-editor-slice.ts` | `restored: { id: string \| null } \| null` (id null = restore gagal); aksi `restoreSettled(id \| null)` dan `restoredHandled()` |
  | Pemicu | `use-create-transaction.ts`, `use-pay-bill.ts` (`useRestoreBillPayment`) | opsi `onRefetched(saved: TransactionDto \| undefined)`, dipanggil di `onSettled` setelah `await refetchAfterChange` |
  | Penerus | `features/transactions/api/use-delete-transaction.ts` | kedua restore memberi `onRefetched: (saved) => dispatch(restoreSettled(saved?.id ?? null))` |
  | Fokus | baru: `features/transactions/components/use-focus-after-transaction-restore.ts`, dipanggil di tempat yang sama dengan `useFocusAfterTransactionDelete` (`transaction-list.tsx` 2×, `recent-transactions.tsx`) | aturan di tabel T. Pembantu `rowControl` dan fallback kontrol pertama atau `#konten` diekspor dari `lib/use-focus-after-delete.ts`, tanpa perubahan perilaku (test-nya menjaga) |

  | # | Keadaan → kejadian | Hasil | Test |
  |---|---|---|---|
  | T1 | restore berhasil → refetch selesai | `restored = { id: X }` | slice + `mutations.test.tsx` |
  | T2 | daftar menampilkan X, fokus di `body` | fokus ke baris X | hook test + regresi (b) di `transaction-dialogs.test.tsx` (sudah menguji Urungkan bersama daftar), **cek mutasi** |
  | T3 | fokus tidak di `body` (pembanding: baris berikutnya) | tidak pindah; dikosongkan | hook test + pembanding di `transaction-dialogs.test.tsx` (perilaku sekarang dijaga) |
  | T4 | X tidak tampil, fokus di `body` | kontrol pertama daftar, lalu `#konten` | hook test |
  | T5 | restore gagal (`id: null`), fokus di `body` | kontrol pertama daftar (mis. "Hapus filter" kembali) | hook test + `mutations.test.tsx` |
  | T6 | daftar tersembunyi lalu tampil dengan `restored` masih terisi | hanya pindah bila fokus di `body` saat itu; selalu dikosongkan | hook test dengan `<Activity>` |
  | T8 | (c) restore pembayaran tagihan berhasil → refetch selesai | `restored = { id: X }`, lalu T2 | regresi (c), **cek mutasi** |

  **Cek mutasi:** test regresi B1, T2, dan T8 masing-masing dijalankan dengan penjaga atau dispatch-nya dimatikan sementara (backup ke root scratchpad, `cp` dicek), harus merah, lalu dipulihkan dan `git diff` diperiksa.

  **Cek browser** (setelah full jest hijau, agent-browser tertutup saat jest): alur (a), (b), (c) dan pembandingnya, dengan probe U1, di 390/1024/1440 × terang/gelap. Di 390 alurnya lewat daftar HP (hapus di halaman ubah). Syarat lulus: tidak ada baris probe dengan `active=body` setelah data dimuat ulang, dan ring fokus terlihat di screenshot. axe 0 di /bills dan /transactions.

  **Tidak berubah:** `toast.tsx`, rancangan F8, `useFocusAfterDelete` (selain ekspor pembantu).

  **Hasil U2b (22 Des).** Putusan user: U2b di-commit dengan celah 1–2 frame di bawah tercatat; celahnya ditutup di U2c.
  - Pemeriksaan awal: tree bersih di `f6473b1`, port 3100 kosong, 0 proses node, CPU 23%; `ListAgents`: satu sesi lain ("Review plan unit test coverage") idle.
  - Kode, sesuai tabel di atas, dengan tiga perbedaan:
    - hook baru `useFocusAfterTransactionRestore(container)` dipanggil **dari dalam** `useFocusAfterTransactionDelete`, bukan di 3 tempat pemanggilannya: setiap daftar yang memindah fokus setelah hapus juga menangani Urungkan-nya, jadi keduanya tidak bisa terpisah;
    - hook itu tidak menerima `ids`: baris dicari di DOM daftar (`rowControl`), karena `restored` baru diisi setelah refetch, sehingga DOM yang ter-commit sudah memuat id server;
    - pembantu yang diekspor dari `lib/use-focus-after-delete.ts` adalah `rowControl` dan `focusRowOrList(root, row)` (baris, lalu kontrol pertama daftar, lalu `#konten`), dipakai juga oleh `useFocusAfterDelete` dengan perilaku yang sama (`use-focus-after-delete.test.tsx` hijau).
  - Test baru (16): slice 2; `mutations.test.tsx` 4 (T1, T5, T8 berhasil dan gagal; mencatat `isInvalidated` daftar saat `restored` diisi); `use-focus-after-transaction-restore.test.tsx` 8 (T2, T3, T4 dua varian, T5 dua varian, T6 dua varian); `transaction-dialogs.test.tsx` 2 (regresi (b) dan (c)). Test pembanding F8 (`:333`) diperkuat: menunggu id server, lalu satu frame, baru memeriksa fokus. API palsu di file itu sekarang menjawab `POST /api/bills/{id}/payments`.
  - Sebelum perbaikan (`u2b-red.log`): 11 merah. Regresi (b) dan (c) merah karena fokus di `body`; 4 test mutasi merah karena `restored` tidak pernah diisi; 5 test slice merah karena field-nya belum ada; suite hook gagal karena modulnya belum ada. Pembanding F8 hijau, karena menjaga perilaku sekarang.
  - Cek mutasi (`u2b-mutate.sh`: cadangan `m-*.bak` di root scratchpad, `cmp` setelah salin dan setelah pulih, semuanya "restored ok"):
    - M1, penjaga `body` dimatikan → 4 merah: 3 test hook T3/T5/T6 dan pembanding F8;
    - M2, dispatch `restoreSettled` dihapus → 6 merah: regresi (b), (c), dan 4 test mutasi;
    - M3, `onRefetched` sebelum refetch di `useCreateTransaction` → 3 merah: 2 test mutasi dan regresi (b);
    - M4, sama di `useRestoreBillPayment` → 3 merah: 2 test mutasi dan regresi (c). Berbeda dari U2a, urutan ini juga dijaga test halaman.
  - typecheck exit 0; eslint `--max-warnings=0` exit 0; prettier merapikan 3 file, lalu `--check` lulus.
  - Full jest run 1 (`u2b-jest-1.log`, CPU 76% sebelum run, terutama `Screen_intf`): exit 1, 2 gagal: test pertama `category-breakdown.test.tsx` dan `monthly-trend.test.tsx` habis waktu 20 s. Gejalanya sama dengan N1 di U0, dan kedua file itu tidak memakai kode yang diubah; penyebabnya **BELUM TERBUKTI** (bahan U6). Run 2 (`u2b-jest-2.log`, CPU 85%): exit 0, 128 suite, 1.373 test, 60 s, tanpa `console.error`. Run 3 sebelum commit, setelah pemindahan komentar (`u2b-jest-3.log`, CPU 32%): exit 0, 1.373 test, 93 s.
  - Browser (`next dev` 16.4.6, agent-browser 0.39.4, akun demo; `u2b-browser.sh`, probe U1 ditambah hitungan baris `optimistic-`; `u2b-verdict.js`). Data: (b) `q=Bug fix klien` (satu-satunya transaksi dengan catatan itu); (c) `q=angsuran 8/12`, pembayaran terbaru "Cicilan laptop" (Des 2026), jadi bisa dibayar ulang; pembanding = baris kedua daftar penuh.

    | Alur | Hasil |
    |---|---|
    | (b) desktop 1024/1440 × terang/gelap | 4/4: fokus akhir "Ubah Bug fix klien" (id server), `:focus-visible`, outline solid 2px. `body` hanya di jendela optimistik (sekitar 0,2 s, `opt=1`, celah yang disengaja); 0 frame `body` sesudahnya |
    | (c) desktop | fokus akhir "Ubah Cicilan laptop …", `:focus-visible`. **Di 3 dari 20 run ada 1–2 frame (19–38 ms) `body`** antara baris kembali dan fokus pindah (lihat di bawah) |
    | pembanding desktop + 390 | 6/6: fokus tetap di baris sesudahnya ("Boba"), 0 frame `body` |
    | (b), (c) di 390 | fokus akhir: (c) baris "Cicilan laptop …"; (b) baris pertama "Ojek online", karena baris September tidak ada di 20 baris pertama (T4). **Temuan, bukan dari U2b:** fokus sudah di `body` sebelum Urungkan. Hapus di halaman ubah HP kembali ke `/transactions` **tanpa** `q` (`edit-transaction-screen.tsx:62`), dan baris yang dihapus tidak ada di daftar itu, jadi `useFocusAfterDelete` melupakannya ("not this list's item") |
    | (a) /bills dan dashboard, 6 kombinasi masing-masing | 12/12 seperti U2a: Bayar di /bills, judul kartu di dashboard, 0 frame `body` |

  - **Penyebab celah 1–2 frame di (c), terbukti** dengan penanda fetch (`u2b-fetch-mark.js`, `u2b-fetch-c-1024-light-g7.log`). `onRefetched` menunggu semua refetch di `refetchAfterChange`, sedangkan daftar sudah merender barisnya begitu query-nya sendiri selesai. Di 9 dari 10 run bertanda, ringkasan selesai lebih dulu dan tidak ada celah. Di run ke-7, daftar selesai lebih dulu (f141), daftar tampil dengan fokus di `body` (f142), ringkasan selesai (f142), lalu fokus pindah (f143).
  - axe (`agent-browser a11y`, axe-core 4.12.1), /transactions dan /bills di 390/1440 × terang/gelap: **0 pelanggaran** di 8/8. /transactions punya 1 "incomplete" color-contrast pada tanda `aria-hidden` dari `Money`; komponen itu tidak diubah.
  - Screenshot yang dilihat: (b) 1440 terang, (c) 1024 gelap, (c) 390 gelap, (b) 390 terang. Ring terlihat.

  **U2c. Tutup celah 1–2 frame: restore memberi tahu daftar begitu refetch daftar selesai (detail; di-review 23 Des, dicek ulang 24 Des).** Commit `fix(transactions): move the focus once the lists are back`. Selesai bila: dengan ringkasan diperlambat, fokus sudah pindah ke baris yang kembali sebelum ringkasan selesai, dibuktikan oleh test hook dan test halaman yang merah lalu hijau (cek mutasi); daftar dan ringkasan tetap diminta sekali; fungsi `refetchAfterChange` dan 9 pemanggil lainnya tidak berubah (11 tempat pemanggilan; dua pemanggil restore, `use-create-transaction.ts:77` dan `use-pay-bill.ts:113` (di HEAD `7b6a242`: `:74` dan `:111`), hanya dipecah menjadi `const done = …` / `await done`); di browser, (c) desktop dengan ringkasan diperlambat punya 0 frame `body` setelah daftar tampil, dan (a), (b), pembanding, serta 390 tidak mundur.

  Context (dicek 22 Des, baca kode dan dokumentasi; semua `file:baris` dibuka ulang di Cek plan 24 Des dan masih cocok; TanStack Query `@tanstack/query-core` 5.105.0, satu salinan, tanpa salinan bersarang di `@tanstack/react-query`):

  | Klaim | Bukti | Putusan |
  |---|---|---|
  | Daftar dan ringkasan punya kunci terpisah | `transactionKeys.lists()` vs `summaries()`, `keys.ts:21-35` | terbukti |
  | `invalidateQueries` memulai fetch semua query aktif yang cocok secara sinkron, lalu mengembalikan satu `Promise.all` | `queryClient.ts:494-512`, `:535-560` | terbukti (kode) |
  | Meng-invalidate daftar dua kali membatalkan fetch pertama dan meminta lagi (`cancelRefetch` bawaan `true`) | `queryClient.ts:538-541`, `query.ts:714-716` | terbukti (kode); karena itu cara ini tidak dipakai |
  | `refetchQueries(…, { cancelRefetch: false })` pada query yang sedang fetch mengembalikan promise fetch itu, tanpa permintaan baru | `query.ts:707-721` | terbukti (kode); jumlah permintaan dijaga test T10 |
  | Fetch dari `invalidateQueries` sudah berjalan saat `listsRefetched` dipanggil tepat sesudahnya, jadi selalu ada fetch untuk diikuti | `Query.fetch` tidak punya `await` sebelum `retryer.start()` (`query.ts:725-869`): `fetchStatus` dan `#retryer` terisi secara sinkron | terbukti (kode, dicek 24 Des) |
  | Saat promise itu selesai, data daftar sudah di cache | fetch asli menunggu promise yang sama lalu `setData` (`query.ts:869-880`), dan reaksinya terdaftar lebih dulu | dari kode, **dibuktikan test T9** |
  | Saat `restoreSettled` dikirim, baris X juga sudah ada **di DOM**, bukan hanya di cache. Dispatch kini selalu datang sebelum pemberitahuan daftar sendiri, yang ditunda `setTimeout(0)` (`notifyManager.ts`, `defaultScheduler`) | (1) hook fokus dipanggil di komponen yang sama dengan query daftarnya: `transaction-list.tsx:98/116` (desktop), `:160/173` (HP), `recent-transactions.tsx:38/42`; (2) `QueryObserver.updateResult` memperbarui hasilnya secara sinkron (`queryObserver.ts:765-786`, dari `onQueryUpdate` `:862`), jadi render yang dipicu Redux sudah membaca data baru (mekanisme U2a) | dari kode (dicek 24 Des), **dijaga T11**. Syarat: hook tidak boleh dipindah ke komponen yang tidak memanggil query daftarnya. Kalau dipindah, fokus tetap di "Hapus filter" (T3), lalu jatuh ke `body`. Komentar di `use-focus-after-transaction-restore.ts` ("The rows carry the server's id by then") ditulis ulang dengan alasan ini |
  | Status sibuk mutasi restore tidak dibaca siapa pun | `grep useIsMutating\|useMutationState` kosong; `useDeleteTransaction` hanya mengembalikan mutasi hapus (`use-delete-transaction.ts:96`) | terbukti; mutasi restore tetap selesai setelah semua refetch, tanpa perubahan |
  | agent-browser tidak bisa menunda satu permintaan | `agent-browser network --help`: `route` hanya `--abort`/`--body` | terbukti; diganti pembungkus `window.fetch` di halaman (preseden: `u2b-fetch-mark.js` mencatat permintaan aplikasi) |
  | (a) di /bills tidak punya celah yang sama | 24 run (U2a 12, U2b 12) dengan 0 frame `body`, tetapi tanpa penanda fetch | **terbukti di U2c-0**: setelah Urungkan hanya `GET /api/bills` yang diminta |

  **U2c-0. Investigasi browser (sebelum test, tanpa perubahan kode).** `next dev`, agent-browser, 1440 terang.
  1. (a) di /bills dengan penanda fetch: permintaan apa saja yang berjalan setelah Urungkan bayar. Bila hanya daftar tagihan, (a) tidak bisa punya celah ini dan tetap di luar U2c. Bila lebih, dilaporkan dan diputuskan bersama user sebelum lanjut.
  2. Kode sekarang (HEAD), (c) 1440 terang, dengan `u2c-delay-summary.js` (pembungkus `fetch` yang menunda `/api/transactions/summary` 500 ms): celahnya harus muncul sekitar 500 ms. Ini membuktikan penundaan bekerja dan menjadi angka "sebelum".
     - Aturan keputusan (ditulis sebelum run): 3 run. **Terbukti** bila di ≥ 2 dari 3 run ada frame `body` berturut-turut selama ≥ 400 ms setelah daftar menampilkan baris dengan id server. Bila tidak, berhenti dan lapor; jangan lanjut ke U2c-1, karena penundaannya tidak bekerja atau diagnosisnya keliru.

  **Hasil U2c-0 (23 Des, `next dev` Turbopack, agent-browser 0.39.4, 1440×900 terang, akun demo, HEAD `7b6a242`).**
  - Pemeriksaan awal: hanya `docs/plans/2026-11-23-unit-tests.md` yang berubah; port 3000 dan 3100 kosong; 0 proses node; CPU 47%. `ListAgents`: satu sesi lain ("Fokus tombol Bayar tagihan"), idle. `/_next/mcp` `get_compilation_issues`: 0.
  - Skrip di scratchpad sesi `022854559551`: probe, verdict, dan penanda fetch disalin dari U2b (sesi `815043450779`, isinya identik, dicek dengan `cmp`). Yang baru: `u2c-delay-summary.js` (dipasang sebelum penanda, jadi "end" ringkasan sudah termasuk penundaan), `u2c-a.sh`, `u2c-browser.sh` (`RUN=<label>`, `DELAY=1`), dan `u2c-showlog.mjs` (log disimpan sebagai string JSON, jadi harus di-decode dulu sebelum dibaca per baris).
  - **Langkah 1, (a) di /bills, 2 run (`u2c-a-run1.log`, `run2`):** setelah Urungkan hanya ada `DELETE /api/transactions/{id}`, lalu `GET /api/bills?date=…`. Fokus pindah dari `dibayar-…` ke `bayar-…` di frame pertama tagihan tampil belum dibayar (run2 f121, 58 ms setelah `GET` selesai); 0 frame `body`. **Putusan:** (a) hanya menunggu daftar tagihan, jadi tidak bisa punya celah ini. (a) tetap di luar U2c, dan `usePayBill` tidak berubah.
  - **Langkah 2, (c) dengan ringkasan ditunda 500 ms, 3 run (`u2c-before{1,2,3}-c-1440-light.log`):**

    | Run | Daftar selesai | Daftar tampil, fokus di `body` | Ringkasan selesai | Fokus ke baris | Celah `body` |
    |---|---|---|---|---|---|
    | before1 | 1981 ms | f151 1995 ms | 2472 ms | f188 2490 ms | **495 ms** |
    | before2 | 2041 ms | f155 2052 ms | 2532 ms | f192 2547 ms | **495 ms** |
    | before3 | 1987 ms | f151 1998 ms | 2492 ms | f189 2506 ms | **508 ms** |

    **Putusan menurut aturan:** terbukti 3/3. Penundaan bekerja, dan fokus menunggu ringkasan, bukan daftar. Di ketiga run, setelah `POST …/payments` setiap `GET` (ringkasan dan daftar) diminta tepat sekali (before1 dibaca 23 Des; before2 dan before3 dibaca 24 Des dengan `u2c-showlog.mjs`, 6 penanda per run). Itu angka "sebelum" untuk T10 dan untuk cek browser setelah perbaikan.
  - Screenshot dilihat (`u2c-before3-c-1440-light.png`): fokus akhir di "Ubah" baris Cicilan laptop, ring terlihat. Browser ditutup, `next dev` dihentikan, port 3000 kosong, 0 proses node.

  **Cek plan 24 Des, HEAD `7b6a242`** (`CLAUDE.local.md` › Cek plan):

  | # | Butir | Putusan |
  |---|---|---|
  | 1 | Status | OK: branch `test/unit-test-gaps`; commit U0 `b42a8f1`, U1 `23eceb3`, U2a `f6473b1`, U2b `7b6a242` cocok; hanya file plan ini yang berubah |
  | 2 | Klaim ke kode sekarang | OK: setiap `file:baris` di Context U2c dan U2c-1 dibuka ulang; TanStack 5.105.0 (`queryClient.ts:494/535/541/550/552`, `query.ts:703/716/721/869/880`, `queryObserver.ts:765/784/862`, `notifyManager.ts:19`); `mutations.test.tsx:295` (`watchRestored`), `transaction-dialogs.test.tsx:77` |
  | 3 | Sampai yang dilihat pengguna | OK sejak review 24 Des (baris "DOM" di Context) |
  | 4 | Konsisten | **diperbaiki:** cek mutasi berbunyi "semua di kedua file mutasi", padahal M6 hanya ada di `optimistic.ts`; T12 tidak menyebut alur mana (sekarang create dan pembayaran tagihan, seperti T9). Commit scope `transactions` ada di `commitlint.config.mjs:10` |
  | 5 | Label test | OK (paragraf "Sebelum perbaikan" di bawah) |
  | 6 | Aturan keputusan | **diperbaiki:** cek (b), (c), pembanding, (a), dan axe belum punya jumlah run dan syarat lulus. Selain itu, syarat "0 frame `body`" akan menggagalkan 390 tanpa ada kemunduran: di U2b (`u2b-browser-all.txt`) (b) dan (c) 390 mencatat 1 baris log `body` di baris "settled" (f104/f95, f244/f109; dikoreksi 26 Des: 1 baris log, bukan 1 frame), karena di HP fokus sudah di `body` sebelum Urungkan (temuan U4). Aturan per alur ada di U2c-2 |
  | 7 | Mandiri | **diperbaiki:** path lengkap skrip dan syarat data ditulis di U2c-2; semua skrip dicek masih ada (24 Des). Perintah axe tidak tersimpan sebagai skrip (U2a/U2b memakai `agent-browser a11y` langsung) |
  | 8 | Ukuran | **dipecah:** U2c-1 semula berisi test, kode (4 file), 5 cek mutasi, full jest, dan sekitar 70 run browser, dalam satu sesi. Sekarang U2c-1 = test, kode, cek mutasi, full jest; U2c-2 = browser, lalu commit. **Pengecualian butir 8 (satu commit untuk dua bagian):** aturan 5 meminta UI dicek di browser sebelum commit, jadi commit ada di U2c-2. Di antara keduanya, perubahannya tetap di working tree, dan Cek plan U2c-2 memeriksanya dengan `git status` |
  | 9 | Teks segar | **diperbaiki:** judul U2 ("menunggu review") dan baris status di atas |

  **U2c-1. Test lalu kode (tanpa commit).** Selesai bila: T9–T12 ditulis dan terlihat sesuai labelnya di kode sekarang (T9, T11, T12 merah; T10 hijau); kode sesuai tabel; T9–T12 hijau; M3–M7 memberi hasil seperti di "Cek mutasi"; typecheck, eslint `--max-warnings=0`, dan prettier exit 0; full jest hijau tanpa `console.error` (browser tertutup). `git status` hanya memuat file di tabel, kedua file test, dan plan ini. Berhenti, tanpa commit.

  | Bagian | File | Perubahan |
  |---|---|---|
  | Penunggu | `features/transactions/api/optimistic.ts` | baru `listsRefetched(queryClient)`: `refetchQueries({ queryKey: transactionKeys.lists(), type: "active" }, { cancelRefetch: false })`, dipanggil tepat setelah `refetchAfterChange`, sehingga bergabung dengan fetch daftar yang sudah berjalan |
  | Pemakai | `use-create-transaction.ts`, `use-pay-bill.ts` (`useRestoreBillPayment`) | `onSettled`: `const done = refetchAfterChange(queryClient)`; bila ada `onRefetched`: `await listsRefetched(queryClient)`, lalu `onRefetched(saved)`; terakhir `await done` (mutasi tetap selesai setelah semua refetch) |
  | Komentar | `features/transactions/components/use-focus-after-transaction-restore.ts` | alasan mengapa baris X sudah ada di DOM saat `restored` diisi (baris "DOM" di Context), tanpa perubahan perilaku |
  | Tidak berubah | fungsi `refetchAfterChange` dan 9 pemanggil lainnya, perilaku hook fokus, slice, `usePayBill` (U2c-0 langkah 1: hanya `GET /api/bills`) | — |

  Kasus tepi: daftar yang tersembunyi (`<Activity>`) tidak aktif, jadi tidak di-refetch oleh keduanya, sama seperti sekarang. Daftar yang `paused` (offline) langsung selesai (`queryClient.ts:552-554`), sehingga pemberitahuan datang dengan data lama dan aturan fallback T4 berlaku; restore-nya sendiri juga tertunda saat offline. Mutasi optimistik lain yang dimulai selama menunggu memanggil `cancelQueries` pada daftar (`optimistic.ts:34`). Fetch yang diikuti lalu batal dengan revert dan selesai tanpa X, jadi fallback T4 juga berlaku. Perilaku sekarang sama (`refetchQueries` menelan error lewat `catch(noop)`, `queryClient.ts:549-551`), jadi tidak ada test baru.

  | # | Keadaan → kejadian | Hasil | Test |
  |---|---|---|---|
  | T9 | restore berhasil; refetch daftar selesai, ringkasan masih berjalan | `restored = { id: X }` sudah diisi, dan daftar di cache sudah memuat X | `mutations.test.tsx`: hook dengan observer daftar dan ringkasan aktif (`useTransactions` + `useTransactionSummary` + `useDeleteTransaction`), `fetchApi` ringkasan ditahan (`deferred`); untuk create dan untuk pembayaran tagihan |
  | T10 | sama | setelah Urungkan, daftar dan ringkasan masing-masing diminta tepat sekali | hitung panggilan `fetchApi` per path di test T9 |
  | T11 | halaman, ringkasan ditahan | fokus sudah di baris X sebelum ringkasan dilepas | `transaction-dialogs.test.tsx`: API palsu bisa menahan ringkasan; regresi (b) dan (c) dengan ringkasan ditahan |
  | T12 | restore gagal, ringkasan ditahan | `restored = { id: null }` sebelum ringkasan selesai | `mutations.test.tsx`, untuk create dan untuk pembayaran tagihan, seperti T9 |

  Sebelum perbaikan: T9, T11, dan T12 merah, karena ringkasan ditahan sehingga `restored` tidak diisi dan fokus tidak pindah (habis waktu menunggu). T10 hijau, karena kode sekarang juga meminta setiap path sekali; T10 penjaga, dan perannya dibuktikan oleh M6 (pola U2a, B2–B5).

  Rancangan test T9/T10: dengan observer daftar dan ringkasan aktif, hapus juga me-refetch keduanya di `onSettled`-nya (`use-delete-transaction.ts:92`). Karena itu `fetchApi` memakai `mockImplementation` per path (pola `transaction-dialogs.test.tsx:77`), bukan urutan `mockResolvedValueOnce`. Hitungan T10 dan penahanan ringkasan dimulai setelah hapus selesai, tepat sebelum Urungkan. Di akhir setiap test T9–T12, ringkasan yang ditahan dilepas, lalu test menunggu mutasi restore selesai. Kalau tidak, update sesudah test berakhir di luar `act()` memicu `console.error`, dan `jest.setup.ts` menggagalkan test itu.

  **Cek mutasi:** M5 menunggu `done` sebelum `onRefetched` (kembali ke "tunggu semua") → T9, T11, T12 merah; M6 `cancelRefetch: true` → T10 merah (permintaan ganda); M7 `listsRefetched` tidak di-await (`onRefetched` jalan begitu refetch dimulai, risiko baru dari perubahan ini) → T9 dan T11 merah. Test `watchRestored` U2b (`mutations.test.tsx:295-309`) tidak menangkap M7, karena query-nya tanpa observer dan `isInvalidated` sudah `true` begitu `refetchAfterChange` dipanggil. M5 dan M7 dilakukan di kedua file mutasi (`use-create-transaction.ts`, `use-pay-bill.ts`); M6 sekali, di `listsRefetched` (`optimistic.ts`). M3/M4 U2b dijalankan ulang di kode baru. Cadangan dan pemulihan memakai pola `u2b-mutate.sh` (cadangan `m-*.bak` di root scratchpad, `cmp` setelah salin dan setelah pulih).

  **Hasil U2c-1 (24 Des, HEAD `7b6a242`, belum di-commit).**
  - Pemeriksaan awal: hanya plan ini yang berubah; port 3000/3100 kosong; 0 proses node; `ListAgents`: satu sesi lain ("Rencana unit test U2c [29f484]"), idle.
  - Kode sesuai tabel U2c-1: `listsRefetched` di `optimistic.ts`; `onSettled` di `use-create-transaction.ts` dan `use-pay-bill.ts` (`useRestoreBillPayment`) menjadi `const done = refetchAfterChange(…)`, lalu, bila ada `onRefetched`, `await listsRefetched(…)` dan `onRefetched(saved)`, lalu `await done`; komentar `use-focus-after-transaction-restore.ts` menulis alasan DOM. `refetchAfterChange` dan 9 pemanggil lainnya tidak berubah (`git diff`).
  - Test baru (8):
    - `mutations.test.tsx` › "Urungkan beside a list and its summary", `describe.each` untuk transaksi dan pembayaran tagihan, 3 test per alur: T9 "names the row as soon as the lists are back, while the summary still loads", T10 "loads the list and the summary once each", T12 "names no row as soon as the lists are back when the undo fails". Helper `deletedOnScreen`: observer `useTransactions` + `useTransactionSummary` aktif, API palsu per path, ringkasan ditahan sejak Urungkan, `release()` melepasnya lalu menunggu `isFetching` dan `isMutating` 0.
    - `transaction-dialogs.test.tsx`: T11 (b) "goes to the row that came back before a slow summary has loaded" dan T11 (c) "goes to a bill's payment that came back before a slow summary has loaded". API palsu menahan ringkasan lewat `holdSummary(queryClient)`; dilepas di akhir test.
  - Sebelum perbaikan: T9 ×2 dan T12 ×2 merah ("Expected length: 1, Received length: 0"); T10 ×2 hijau (penjaga); T11 ×2 merah, dengan fokus di `<body>` sementara tabel sudah menampilkan barisnya dan ringkasan masih `aria-busy="true"`.
  - Sesudah perbaikan: ketiga file (`mutations`, `transaction-dialogs`, `use-focus-after-transaction-restore`) 53/53 hijau, tanpa `console.error`.
  - Cek mutasi (`u2c-mutate.mjs` di `C:/Users/BayuWP/AppData/Local/Temp/claude/s/254645007005/scratchpad/`: cadangan `m-<id>.bak`, dibandingkan byte demi byte setelah salin dan setelah pulih, satu penggantian yang dicek tepat satu kali; log JSON `u2c-<id>.json`). Semua "restored ok":

    | Mutasi | Merah | Sesuai harapan |
    |---|---|---|
    | M5a create menunggu `done` | T9 dan T12 (transaksi), T11 (b) | ya |
    | M5b pembayaran menunggu `done` | T9 dan T12 (pembayaran), T11 (c) | ya |
    | M6 `cancelRefetch: true` | T10 ×2 | ya |
    | M7a create tanpa `await` | T9 (transaksi), T11 (b), dan regresi (b) U2b | ya, ditambah regresi U2b |
    | M7b pembayaran tanpa `await` | T9 (pembayaran), T11 (c), dan regresi (c) U2b | ya, ditambah regresi U2b |
    | M3 (U2b) `onRefetched` sebelum refetch, create | 2 test U2b `watchRestored`, T9 (transaksi), regresi (b), T11 (b) | ya |
    | M4 (U2b) sama, pembayaran | 2 test U2b `watchRestored`, T9 (pembayaran), regresi (c), T11 (c) | ya |

  - typecheck exit 0; eslint `--max-warnings=0` exit 0 (6 file); prettier merapikan satu baris di `mutations.test.tsx` (deklarasi `seen`), lalu `--check` lulus.
  - Full jest run 1 (`u2c1-jest-1.log`, CPU 22% sebelum run): exit 1, 1 gagal. Test pertama `monthly-trend.test.tsx` ("with the server's data") habis waktu 20 s. Gejalanya sama dengan N1 di U0 dan run 1 di U2b, dan file itu tidak memakai kode yang diubah; penyebabnya **BELUM TERBUKTI** (bahan U6). Saat itu ada `npm run dev` + vite dari proyek lain user (`Documents/learning/react/from-zero-to-hero`, mulai 10.54), bukan dari sesi ini, dan tidak dihentikan. Run 2 (`u2c1-jest-2.log`): exit 0, 128 suite, 1.381 test, 60 s, tanpa `console.error`.

  **Cek plan 26 Des, HEAD `7b6a242`** (`CLAUDE.local.md` › Cek plan; sebelum U2c-2). Nomor perbaikan (P1–P7) dijelaskan di Catatan perbaikan 26 Des:

  | # | Butir | Putusan |
  |---|---|---|
  | 1 | Status | OK: branch `test/unit-test-gaps`; 4 commit cocok; tepat 7 file berubah; port 3000/3100 kosong, 0 proses node, CPU 36%; `ListAgents`: satu sesi lain, idle. Full jest run 2 berlaku untuk kode sekarang: keenam file kode dan test terakhir diubah paling lambat 11.05 (24 Des), dan run itu selesai 11.08 |
  | 2 | Klaim ke kode sekarang | OK: `refetchAfterChange` dipanggil di 11 tempat, 9 tidak berubah; TanStack 5.105.0 cocok. **Diperbaiki:** dua nomor baris bergeser karena U2c-1 (`:74` → `:77`, `:111` → `:113`) |
  | 3 | Sampai yang dilihat pengguna | OK: hook fokus dan query daftar tetap di komponen yang sama (`transaction-list.tsx:98/116`, `:160/173`, `recent-transactions.tsx:38/42`) |
  | 4 | Konsisten | **diperbaiki:** P3, P6, P7 |
  | 5 | Label test | OK: tidak berubah sejak U2c-1; cadangan mutasi M3, M4, M6, dan M7b identik dengan kode sekarang (`cmp`) |
  | 6 | Aturan keputusan | **diperbaiki:** P1, P3, P6 |
  | 7 | Mandiri | **diperbaiki:** P2, P4, P5 |
  | 8 | Ukuran | OK: 48 run browser, 16–20 s per run (selisih waktu screenshot U2b), jadi sekitar 13–16 menit; 8 axe; satu commit |
  | 9 | Teks segar | **diperbaiki:** P7 dan baris status |

  **U2c-2. Cek browser, lalu commit.** Selesai bila: semua aturan di bawah lulus, screenshot dilihat, lalu commit `fix(transactions): move the focus once the lists are back` berisi kode, test, dan plan ini.
  - **Sebelum mulai:** aturan 6 (`git status` hanya memuat file U2c-1; port 3000/3100; proses node; `ListAgents`; CPU dicatat). Tidak ada jest yang berjalan. Isi kode dan test harus sama dengan yang diuji full jest run 2, dibuktikan dengan `git hash-object <file>`:

    | File | Hash |
    |---|---|
    | `features/bills/api/use-pay-bill.ts` | `53655ed83b94384c34ea247a6a51faf60ea23511` |
    | `features/transactions/api/mutations.test.tsx` | `b7af6be684bd91b46eac388b5c25d94821399751` |
    | `features/transactions/api/optimistic.ts` | `92abef681e063a71c6c80521fb1b6b13227b1c60` |
    | `features/transactions/api/use-create-transaction.ts` | `a1a91f67c555381c2ded76005511c8a268d3b8d9` |
    | `features/transactions/components/transaction-dialogs.test.tsx` | `5653eb027d3c18c3488f43b8124ae1a11a6ae8fe` |
    | `features/transactions/components/use-focus-after-transaction-restore.ts` | `a5dd3fffd46939f24c6d092a0a6bb9b80d709076` |

  - **Data awal:** `next dev`, cek `/_next/mcp`, lalu masuk sebagai demo **sekali**, walau sesi agent-browser lama masih berlaku. Masuk demo me-reset data demo di Neon dev (`lib/auth-demo-plugin.ts:21`), jadi isinya pasti; tanggal seed dicatat. Jangan masuk ulang di tengah run.
  - **Skrip:** semua disalin dulu ke scratchpad sesi U2c-2 (dicek dengan `cmp`), baru path `S` di salinannya diganti, supaya log dan screenshot lama tidak tertimpa. Sumbernya, semua dicek masih ada 26 Des, di bawah `C:/Users/BayuWP/AppData/Local/Temp/claude/s/`:
    - (b), (c), dan pembanding: `022854559551/scratchpad/u2c-browser.sh <b|c|compare> <width> <light|dark>`, dengan `RUN=<label>` (label baru setiap run) dan `DELAY=1` untuk penundaan ringkasan 500 ms. Dari folder yang sama: `u2c-probe-start.js`, `u2c-probe-dump.js`, `u2c-verdict.js`, `u2c-fetch-mark.js`, `u2c-delay-summary.js`, `u2c-showlog.mjs` (pembaca log). Salinannya ditambah satu baris: apakah baris yang dipulihkan ada di daftar.
    - (a): `815043450779/scratchpad/u2b-a-browser.sh <bills|dashboard> <width> <light|dark>`, yang memakai `u2a-focus-submit.js`, `u1-probe-start.js`, dan `u2a-verdict.js` dari `273577113526/scratchpad/`. Nama screenshot di salinannya diganti dari `u2b-a-…` ke `u2c2-a-…`.
    - Nilai "settled" diambil dari `u2c-verdict.js`: baris log pertama dengan toast "Transaksi dikembalikan", tanpa baris `optimistic-`, dan daftar tidak kosong. Baris log `body` sesudahnya ada di `bodyAfterSettled`. Probe hanya mencatat baris saat keadaan berubah, jadi jumlahnya adalah jumlah baris log, bukan jumlah frame; lamanya dihitung dari `ms` baris berikutnya.
  - **Pemeriksa:** skrip kecil di scratchpad menilai verdict dan log terhadap aturan di bawah, termasuk jumlah `GET`. Sebelum dipakai, ia dijalankan pada log `u2c-before{1,2,3}-c-1440-light.log` (U2c-0) dan harus menilai ketiganya **gagal**.
  - **Cara menjalankan:** per kelompok (satu baris tabel) di latar belakang. Run tetap berurutan, karena semuanya mengubah akun demo yang sama.
  - **Syarat data:** sebelum hapus, skrip mencetak `rows:`. Untuk (b) dan (c) nilainya harus 1 (`q=Bug fix klien`, `q=angsuran 8/12`, pembayaran Cicilan laptop Des 2026). Kalau tidak, berhenti dan lapor, jangan ganti datanya sendiri. Dihitung dari kode seed 26 Des: nilainya 1 untuk seed 26, 27, 28, dan 31 Des. Pada seed 2 Jan 2027 "angsuran 8/12" tidak ada lagi. Jadi U2c-2 dijalankan paling lambat 31 Des, atau kata carinya diganti bersama user.
  - **Aturan keputusan** (ditulis sebelum run; satu run yang gagal → berhenti, lapor, tanpa commit):

    | Cek | Run | Lulus bila |
    |---|---|---|
    | (c) desktop, ringkasan ditunda (`DELAY=1`) | 1024/1440 × terang/gelap, 3 run per kombinasi = 12 | 12/12: `bodyAfterSettled: []`, fokus akhir di baris Cicilan laptop, `focusVisible: true`; penanda: setiap `GET` sesudah `POST …/payments` diminta sekali (U2c-0: celah 495–508 ms) |
    | (c) desktop tanpa penundaan | 1024 terang, 10 run | 10/10 `bodyAfterSettled: []`. Ini bukti pendukung: di U2b celahnya muncul di 3/20 run, jadi bukti utamanya baris di atas |
    | (b) desktop, ringkasan ditunda (`DELAY=1`) | 1024/1440 × terang/gelap, 1 run = 4 | 4/4: `bodyAfterSettled: []`, fokus akhir "Ubah Bug fix klien", `focusVisible: true`; penanda: setiap `GET` sesudah `POST /api/transactions` diminta sekali. `body` hanya di jendela optimistik (`bodyBeforeSettled`, `opt=1`), celah yang disengaja |
    | pembanding | 390/1024/1440 × terang/gelap, 1 run = 6 | `bodyBeforeSettled: []` dan `bodyAfterSettled: []`; `focus-id` fokus akhir sama dengan `focus-id` di baris log pertama (baris yang memegang fokus setelah hapus). Namanya bergantung pada data seed, jadi bukan syarat |
    | (b), (c) di 390 | terang/gelap, 1 run = 4 | **tidak mundur dari U2b:** fokus akhir di baris yang dipulihkan bila baris itu ada di daftar, kalau tidak di baris pertama daftar (T4); `focusVisible: true`; `bodyAfterSettled` paling banyak 1 baris log (U2b terang: 1 baris, 129 ms untuk (b) dan 233 ms untuk (c), karena fokus sudah di `body` sebelum Urungkan, temuan U4). Kalau sekarang 0, itu dicatat sebagai pengamatan, bukan syarat |
    | (a) | /bills dan dashboard × 390/1024/1440 × terang/gelap, 1 run = 12 | seperti U2a/U2b: /bills fokus akhir di `bayar-…`, dashboard di judul `bill-dashboard`; `bodyRowsAfterReload: []` |
    | axe (`agent-browser a11y`) | /transactions dan /bills × 390/1440 × terang/gelap = 8 | 0 pelanggaran di 8/8. "Incomplete" color-contrast yang sudah ada (tanda `aria-hidden` `Money`) dicatat, bukan gagal |
    | screenshot | (c) 1440 terang dengan penundaan, (b) 1024 gelap, (c) 390 gelap, (a) /bills 1024 gelap | dilihat; ring fokus terlihat di elemen fokus akhir |

  - **Sesudahnya:** browser ditutup, `next dev` yang dijalankan langkah ini dihentikan. Full jest **tidak** perlu diulang bila keenam hash di atas masih sama; kalau ada yang berbeda, kembali ke U2c-1. `git status` harus tetap tepat 7 file (`next dev` bisa menulis ulang `AGENTS.md`). Hasil dicatat dan U2 dicentang di plan ini, lalu commit lewat `git commit -F`.
  - **Tidak teruji lagi di browser:** pada seed 26 Des, 34 transaksi lebih baru dari angsuran 8/12, jadi barisnya tidak ada di 20 baris pertama HP, dan (c) di 390 hanya menguji T4. T2 di HP bersandar pada run U2b (seed 21 Des: 19 lebih baru, jadi baris itu tepat ke-20) dan test hook.
  - **Belum dicek, di luar U2c:** dashboard "Transaksi terbaru" (`recent-transactions.tsx:42`) memakai hook yang sama, dan dashboard punya observer ringkasan bulan. Status "belum dicek" sejak U1. Menurut kode, fokus setelah hapus di sana ada di baris berikutnya atau di "Lihat semua". Keduanya tidak hilang saat Urungkan, jadi celah ini tidak mungkin muncul di sana.

  **Hasil U2c-2 (26 Des, 19.07–19.25 WIB, `next dev` 16.4.6, agent-browser 0.39.4, akun demo, HEAD `7b6a242` + perubahan U2c-1).**
  - Pemeriksaan awal: tepat 7 file berubah; keenam hash cocok; port 3000/3100 kosong; 0 proses node; CPU 20%; `ListAgents`: satu sesi lain, idle. `get_compilation_issues`: 0. Masuk demo sekali (19.09), seed 26 Des, 426 transaksi, sama dengan hitungan dari kode seed.
  - Skrip di scratchpad sesi `897998354699`: salinan sesuai "Skrip", ditambah `u2c2-check.mjs` (pemeriksa) dan `u2c2-group.sh` (satu kelompok, berhenti di kegagalan pertama). Pemeriksa menilai ketiga log `u2c-before*` gagal, hanya karena `body` sesudah "settled" dan fokus yang datang sesudah ringkasan. Setelah kelompok pertama, pemuatan halaman kedua dilewati bila tema sudah benar; waktu tunggu yang ikut diukur tidak berubah.

    | Cek | Hasil |
    |---|---|
    | (c) desktop, ringkasan ditunda | 12/12: `bodyAfterSettled: []`, fokus di "Ubah Cicilan laptop …" 469–505 ms **sebelum** ringkasan selesai (U2c-0: 14–18 ms sesudahnya); setiap `GET` sekali |
    | (b) desktop, ringkasan ditunda | 4/4: `bodyAfterSettled: []`, fokus di "Ubah Bug fix klien" 478–506 ms sebelum ringkasan; setiap `GET` sekali; `body` hanya di jendela optimistik |
    | (c) desktop tanpa penundaan | 10/10 `bodyAfterSettled: []`. Bukan bukti untuk celahnya: di kesepuluh run ringkasan selesai 3–10 ms lebih dulu daripada daftar, jadi kondisi celah tidak pernah terjadi |
    | pembanding | 6/6: fokus tetap di baris sesudahnya ("Gaji bulanan"), 0 baris log `body` |
    | (b), (c) di 390 | 4/4: baris yang dipulihkan tidak ada di 20 baris pertama, fokus di baris pertama ("Makan siang", T4); 1 baris log `body` sesudah "settled", 71–110 ms (U2b terang: 129 dan 233 ms) |
    | (a) | 12/12: /bills 6 di "Bayar Paket data", dashboard 6 di judul "Tagihan terdekat"; `bodyRowsAfterReload: []` |
    | axe 4.12.1 | 0 pelanggaran di 8/8. /transactions: 1 "incomplete" color-contrast pada tanda `aria-hidden` dari `Money`, sudah ada sebelumnya |
    | screenshot | dilihat: (c) 1440 terang dengan penundaan, (b) 1024 gelap, (c) 390 gelap, (a) /bills 1024 gelap; ring terlihat di keempatnya |

  - `/_next/mcp` `get_errors`: kosong. Browser ditutup dan `next dev` dihentikan. Full jest tidak diulang, karena keenam hash masih sama dengan yang diuji run 2 U2c-1.
- [ ] **U3. Keluar = muat ulang penuh.** Selesai bila: test (berhasil → navigasi penuh ke `/`; gagal → tetap di halaman + toast) merah lalu hijau, dan setelah Keluar DOM tidak memuat nama atau email akun. Detail: setelah U2. Bahan rincian: preseden `redirectToLogin` di `lib/query-client.ts` (navigasi penuh, bisa diganti di test lewat `onUnauthorized`); alasan memakai `replace`, bukan `assign`; kemungkinan balapan 401 dari refetch yang sedang berjalan dengan `replace("/")` (diamati, bukan langsung diperbaiki); nasib `useResetOnHide` di `SignOutButton` (dibuktikan sebelum dihapus). Saran review: U3 bisa dikerjakan sebelum U1/U2 karena kecil dan berdiri sendiri (user memutuskan).
- [ ] **U4. Daftar celah.** Selesai bila: setiap cabang yang belum tercakup di file berputusan "test" atau "U4" pada tabel di atas punya satu putusan (**test**, **bukan perilaku**, atau **e2e**), dan jenis setiap file "Server Component pembungkus" sudah dicek dari isinya. Detail: setelah U3. Bahan (usulan dari U2b, putusan user belum ada): di 390, hapus di halaman ubah setelah mencari kembali ke `/transactions` tanpa `q` (`edit-transaction-screen.tsx:62`), sehingga fokus jatuh ke `body` sebelum Urungkan.
- [ ] **U5. Test celah**, satu commit per area. Selesai bila: setiap cabang berputusan "test" punya test dengan cek mutasi. Detail: setelah U4.
- [ ] **U6. Batas coverage di CI.** Selesai bila: CI menjalankan test sekali dengan coverage dan gagal bila angka turun, baik global maupun per file logika inti (`lib/money.ts`, `budget-status.ts`, `bill-schedule.ts`, `bill-overview.ts`, `periods.ts`, `lib/date.ts`). Detail: setelah U5. Bahan rincian:
  - hasil U0: timeout bukan karena coverage, tapi run pertama mencapai 19–21 s dengan batas 20 s. Yang perlu diputuskan bersama user: apakah dugaan "cache dingin" dibuktikan dulu (mis. dua run berturut-turut setelah cache Jest dibersihkan), dan bagaimana CI, yang selalu dingin, diperlakukan;
  - pilihan provider (`v8` vs babel diukur, dan angka batas diukur dengan provider yang dipilih);
  - cek mutasi batas dengan menghapus test salah satu file inti, dengan penurunan yang diharapkan dicatat sebelumnya;
  - `db/index.ts` tetap dihitung (kode app), atau dikecualikan dengan alasan tertulis, diputuskan bersama user.
- [ ] **U7. Dokumen, cek akhir, push.** Selesai bila: AGENTS.md (perintah coverage, batas, kapan menaikkannya), README (jumlah test, coverage) diperbarui; typegen, tsc, eslint, prettier, full jest 2×, `test:coverage` 1×, build env dummy CI, dan `npm run lighthouse` semuanya exit 0; self-review `git diff develop...HEAD`; push setelah konfirmasi. Detail: setelah U6.

## Verifikasi
- Setiap test baru: merah di bawah mutasinya, lalu hijau; full jest 2× hijau, 0 `console.error`.
- typegen, tsc, eslint, prettier exit 0; build env dummy CI sukses; `npm run lighthouse` exit 0.
- Browser: fokus akhir ketiga alur Urungkan (a), (b), (c) dan pembandingnya tidak di `body`, di 390/1024/1440 × terang/gelap (pengecualian sementara: lihat "Selesai bila" U2); setelah Keluar, DOM tanpa nama atau email akun; axe 0 di halaman yang disentuh.
- CI: job `ci` di PR menjalankan test dengan coverage dan lolos; log menunjukkan angka coverage.

## Catatan perbaikan
- **21 Des, review plan (sebelum U0):** versi pertama plan ini (cadangan: scratchpad sesi 21 Des, `2026-11-23-unit-tests.orig.md`) punya kesalahan berikut. Penyebab bersamanya: plan ditulis dari ringkasan (laporan coverage, nama file, jawaban keputusan) tanpa membuka file yang diklaim, dan rancangan ditulis sebelum buktinya ada.
  - **Salah fakta:** `user-card.tsx` dan `redirect-if-signed-in.tsx` disebut "komponen auth sisi klien" dan dijadwalkan untuk test RTL di U5a, padahal keduanya Server Component (`user-card.tsx:15-16`, `redirect-if-signed-in.tsx:5`). Penyebab: file dikelompokkan dari folder dan pola nama di laporan coverage. Diperbaiki: tabel per file dengan kolom bukti; keduanya → Cypress.
  - **Salah fakta:** `db/index.ts` disebut "bukan kode app", padahal itu koneksi database yang diimpor route handler (`app/api/bills/route.ts:1`). Diperbaiki: dicatat sebagai kode app; keputusannya di U6.
  - **Pembuktian lemah:** U0 akan mencatat "timeout karena instrumentasi" sebagai terbukti dari satu run hijau tanpa coverage, padahal memori 6 Des mencatat timeout yang sama tanpa coverage. Diperbaiki: aturan keputusan dengan run bergantian, durasi per test, dan beban CPU.
  - **Rancangan sebelum bukti:** U2 menetapkan target fokus ("baris transaksi yang dipulihkan, `data-focus-id`") sebelum U1. Rancangan itu melewatkan pergantian id `optimistic-N` → id server, perebutan fokus, dan barang yang tidak tampil. Diperbaiki: U2 dirinci setelah U1, dan ketiga jebakan wajib ada di tabel transisi U1.
  - **Penjaga terlalu lemah:** U6 hanya memakai batas global, yang tetap lolos walau logika kritis turun. Selain itu, cek mutasi "hapus satu test file" bisa tidak menembus batas global yang punya slack pembulatan. Diperbaiki: batas per file untuk logika inti, dan cek mutasi pada file inti.
  - **Preseden terlewat:** U3 merancang helper navigasi baru tanpa mencari `window.location` di repo; `redirectToLogin` (`lib/query-client.ts`) sudah memakai pola yang sama. Diperbaiki: dicatat sebagai bahan rincian U3.
  - **Proses:** aturan inti dan format plan baru dipindah ke `CLAUDE.local.md` (dimuat setiap sesi, tidak di-commit) atas keputusan user.
- **21 Des, U0:** percobaan pertama C1 berhenti setelah 1 s. Penyebabnya helper-ku sendiri, bukan Jest: config pembungkus mengimpor `jest.config.mjs` dengan path Windows absolut, sedangkan loader ESM Node hanya menerima URL `file:///` (`ERR_UNSUPPORTED_ESM_URL_SCHEME`, "Received protocol 'c:'"). Importnya diganti ke `file:///…`, lalu C1 dijalankan ulang dengan label yang sama. Akibatnya log percobaan yang gagal **tertimpa**, melanggar aturan 14 (satu log per run). Isi errornya hanya tersimpan di catatan ini; ke depan, run ulang memakai label baru. Urutan N/C tetap berselang-seling, karena run yang gagal itu tidak menjalankan test apa pun.
- **21 Des, U0:** skrip run versi pertama memakai `*>` dengan `ErrorActionPreference = Stop`. Di PowerShell 5.1, baris stderr pertama dari Jest akan menghentikan skrip. Ini diganti ke `Start-Process` dengan redirect sebelum run pertama, jadi tidak ada run yang terpengaruh.
- **21 Des, U2a:** cek axe pertama mencetak "violations PARSE" di 8 kombinasi. Helper-ku membaca output `--json` lewat pipe dan mendapat string kosong; itu kegagalan helper, bukan hasil axe. Output mentah dibaca dulu, lalu loop diulang dengan membaca baris ringkasan `violations: N`. Hasil yang tercatat hanya dari run kedua.
- **21 Des, U2a:** rancangan U2 menyebut efek `unpaid` "dengan pola `useFocusAfterPayment`" (`requestAnimationFrame`). Setelah kodenya dibaca, rAF tidak dipakai; alasannya ada di Hasil U2a. Mutasi urutan menunjukkan B1 tidak menjaga urutan refetch → `onUndone`; urutan itu hanya dijaga test hook.
- **22 Des, U2b:** rancangan U2b menyebut hook baru "dipanggil di tempat yang sama" (3 tempat) dengan argumen `ids`. Setelah kodenya ditulis, hook dipanggil dari dalam `useFocusAfterTransactionDelete` dan tidak memakai `ids`; alasannya ada di Hasil U2b.
- **22 Des, U2b:** syarat lulus browser ("tidak ada `active=body` setelah data dimuat ulang") tidak menyebut bahwa "data dimuat ulang" untuk daftar dan untuk `onRefetched` adalah dua saat yang berbeda. Rancangan U2 ("penanda diisi setelah refetch selesai") melewatkan hal ini: daftar bisa tampil lebih dulu daripada ringkasan. Akibatnya ada celah 1–2 frame di sebagian run (c), terbukti di Hasil U2b. Putusan user (22 Des): diterima di U2b, ditutup di U2c.
- **22 Des, U2b:** dugaan pertamaku untuk celah itu kucek dengan 3 run bertanda, dan ketiganya tidak menunjukkan celah. Aku tidak menarik kesimpulan dari situ; run bertanda diulang sampai celahnya muncul (run ke-7), baru penyebabnya dicatat terbukti.
- **22 Des, U2b:** full jest run 1 gagal (2 test grafik habis waktu 20 s, CPU 76%). Tidak diperbaiki dan tidak disimpulkan; run 2 dengan log baru hijau. Kedua log disimpan.
- **22 Des, U2b:** di `use-create-transaction.ts` tipe `CreateOptions` sempat kusisipkan di antara komentar dokumentasi dan fungsinya, sehingga komentar fungsi menempel ke tipe. Tertangkap saat review diff sebelum commit; tipe dipindah ke atas komentar, lalu eslint, prettier, dan `mutations.test.tsx` dijalankan ulang (hijau).
- **23 Des, review rincian U2c:** cek mutasi versi pertama (M5, M6) hanya menjaga jalur "terlambat" (kembali ke "tunggu semua") dan "permintaan ganda". Jalur "terlalu cepat" belum dijaga: `onRefetched` jalan sebelum daftar selesai dimuat. Ini risiko baru dari perubahan ini, dan test U2b tidak menangkapnya. Diperbaiki: M7. Selain itu ditambahkan aturan keputusan U2c-0 langkah 2, rancangan API palsu T9/T10, dan kasus tepi `cancelQueries`.
- **23 Des, U2c-0:** run (a) pertama kubaca dengan `grep` per baris dan tidak menemukan penanda fetch. Sempat kukira penandanya tidak terpasang. Penyebabnya cara bacaku sendiri: `agent-browser eval` menyimpan log sebagai satu string JSON, jadi baris barunya tertulis `\n`. Log yang sama di-decode dengan `u2c-showlog.mjs` dan penandanya ada. Run itu tidak diulang karena kesalahan ini. Run2 kujalankan untuk memastikan hasil run1; langkah 1 di plan tidak menyebut jumlah run.
- **24 Des, review ulang rincian U2c (setelah U2c-0):**
  - **Klaim penentu tidak tertulis:** rancangan hanya membuktikan bahwa data daftar sudah ada di cache saat `restored` diisi, padahal hook mencari baris di DOM. Setelah perubahan ini dispatch selalu datang sebelum pemberitahuan daftar (`setTimeout(0)`), jadi DOM benar hanya karena hook dan query daftar ada di komponen yang sama. Diperbaiki: baris "DOM" di Context U2c beserta syaratnya, dan komentar hook masuk tabel U2c-1.
  - **Kontradiksi:** "`refetchAfterChange` dan 11 pemanggilnya tidak berubah", padahal 2 dari 11 tempat pemanggilan itu diubah di U2c-1. Diperbaiki: "fungsi dan 9 pemanggil lainnya".
  - **Kurang lengkap:** belum tertulis bahwa T10 hijau sebelum perbaikan (penjaga, dijaga M6), belum ada pelepasan ringkasan yang ditahan di akhir test (risiko `console.error`), dan belum ada aturan keputusan untuk cek browser "sesudah". Ketiganya ditambahkan.
  - **Laporan lebih luas dari bukti:** laporan U2c-0 di chat menyebut "daftar dan ringkasan masing-masing diminta tepat sekali" untuk semua run, padahal plan baru mencatatnya untuk before1. Log before2 dan before3 dibaca 24 Des, dan hasilnya sama; plan diperbarui.
- **24 Des, Cek plan U2c-1 (aturan baru `CLAUDE.local.md` › Cek plan, pertama kali dipakai):** review 24 Des sebelumnya masih melewatkan empat hal. (1) Cek mutasi berbunyi "semua di kedua file mutasi", padahal M6 hanya ada di `optimistic.ts`. (2) T12 tidak menyebut alurnya. (3) Cek browser selain (c) belum punya jumlah run dan syarat lulus. Syarat "0 frame `body`", bila dipakai juga untuk 390, akan menggagalkan run tanpa ada kemunduran: di U2b, 390 mencatat 1 frame `body` di frame "settled" (`u2b-browser-all.txt`). (4) Path skrip dan syarat data belum ditulis lengkap. Penyebabnya, review itu hanya memeriksa temuan yang sedang dibahas, bukan seluruh langkah. Selain itu, U2c-1 terlalu besar untuk satu sesi, jadi dipecah menjadi U2c-1 dan U2c-2, dengan satu commit di U2c-2 (aturan 5).
- **24 Des, U2c-1:** dua penyimpangan kecil dari rincian. (1) Rincian menulis T10 "hitung panggilan di test T9"; T10 kubuat sebagai test tersendiri, supaya M6 hanya memerahkan T10 dan label penjaga/merah tetap terpisah. (2) Pada run merah pertama, T9/T12 gagal sebagai "Exceeded timeout of 5000 ms for a test", karena `waitFor` dan test sama-sama 5 s, sehingga tidak ada assertion yang terbaca. `waitFor` penanda diberi batas 1 s (pola `expectFocusOn` di `transaction-dialogs.test.tsx`), lalu run merah diulang: "Expected length: 1, Received length: 0". Hasil merah yang dicatat dari run kedua.
- **26 Des, Cek plan U2c-2:** kode U2c-1 tidak bermasalah, tetapi rincian U2c-2 (ditulis dan dicek 24 Des) masih punya tujuh kesalahan. Penyebab bersamanya: angka dan nama dari run U2b disalin sebagai syarat tanpa membuka kode seed dan skrip yang menghasilkannya.
  - **P1, syarat bergantung pada hari seed:** 390 menuntut fokus akhir di "Ojek online" (b) dan "Cicilan laptop" (c), dan pembanding menyebut "Boba". Itu isi seed 21 Des. Pada seed 26 Des baris angsuran 8/12 tidak tampil di HP, jadi fokus benar jatuh ke baris pertama, dan run akan dinilai gagal tanpa kemunduran. Diperbaiki: syarat relatif terhadap daftar yang tampil.
  - **P2, data awal tidak ditulis:** plan tidak menyebut masuk demo, padahal itu me-reset data, dan tidak menyebut bahwa "angsuran 8/12" hilang pada seed Januari. Diperbaiki: masuk demo sekali di awal, dan batas 31 Des.
  - **P3, salah baca probe:** "tepat 1 frame" di 390 sebenarnya 1 baris log, yang lamanya 129 ms (f104→f108) dan 233 ms (f244→f248). Diperbaiki: satuannya "baris log".
  - **P4, skrip (a):** akan menimpa screenshot U2b, dan memakai tiga file dari sesi `273577113526` yang tidak disebut. Petunjuk cadangan "salin dari sesi U2b" juga keliru, karena `u2c-delay-summary.js` dan `u2c-showlog.mjs` tidak ada di sana. Diperbaiki: semua sumber ditulis dan disalin dulu.
  - **P5, patokan lemah:** "`git diff --stat` sama" tidak membuktikan isi yang sama, dan angkanya tidak dicatat. Diperbaiki: hash per file.
  - **P6, (b) tanpa penundaan:** `use-create-transaction.ts` juga berubah, tetapi run (b) tidak menunda ringkasan, sehingga celahnya bisa tidak terlihat. Diperbaiki: `DELAY=1`, jumlah run tetap 4.
  - **P7, teks bertentangan:** "Selesai bila" U2 dan Verifikasi menulis "tidak pernah" di `body`, padahal jendela optimistik (b) dan 390 sudah diterima. Diperbaiki: fokus akhir, dengan pengecualiannya disebut.
- **26 Des, U2c-2:** kelompok "(c) desktop tanpa penundaan" (10 run) tidak menambah bukti, karena ringkasan selalu selesai lebih dulu. Aturannya tidak mensyaratkan urutan itu, jadi 10/10 lulus tanpa pernah menguji celahnya. Ke depan, cek balapan memakai penundaan, atau syaratnya menyebut urutan yang harus terjadi. Selain itu, percobaan pertamaku mengubah skrip lewat `python` gagal (tidak jalan di mesin ini) dan galatnya kusembunyikan dengan `2>/dev/null`. Skripnya tetap utuh, dan perubahannya dibuat dengan `node` setelah kelompok pertama selesai.
