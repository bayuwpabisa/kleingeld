# Plan 21 Nov 2026: audit aksesibilitas, cross-browser, dan security headers (CSP)

Dikerjakan mulai 5 Des (jadwal bergeser; task dikerjakan berurutan).

**Status 5 Des:** branch `chore/a11y-security-audit` dari develop `1a47a3c`. A0 selesai. **Berikutnya: A1** (audit aksesibilitas).

## Context
Jadwal 21 Nov: *Audit accessibility dan cross-browser (keyboard, screen reader, axe, Chrome, Firefox, Edge, Safari bila ada akses) + security headers (CSP dan lainnya)*. Output: **axe tanpa pelanggaran di halaman utama; ringkasan audit di README**. Sesudah task ini: task tambahan "Kelola kategori" (lihat catatan di `docs/mvp-scope.md`), lalu rilis v0.3.

Keadaan awal (dicek 5 Des):
- Belum ada security header: `next.config.ts` tanpa `headers()`, `poweredByHeader` default (`X-Powered-By: Next.js`). `proxy.ts` hanya mengecek cookie sesi untuk lima path app.
- Script inline: `themeScript` di `<head>` (`app/layout.tsx`), ditambah script inline Next/React (data flight, reveal Suspense). Atribut `style=` inline di meter budget (`budget-meter.tsx`), progres cicilan (`bills.tsx`), grafik kategori, dan preview landing. Atribut style tidak bisa diberi nonce, jadi `style-src` butuh `'unsafe-inline'` di varian mana pun.
- Panduan Next (`node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`): CSP dengan nonce membuat semua halaman dirender per request dan **tidak kompatibel dengan Partial Prerendering**; tanpa nonce, header statis di `next.config`; SRI (hash) masih eksperimental.
- Aksesibilitas yang sudah ada: skip link (`components/ui/skip-link.tsx`) di `/`, `/login`, dan layout `(app)`; 34 file test memakai jest-axe; axe di browser 0 pelanggaran per fitur di task-task sebelumnya, tetapi belum pernah ada satu audit menyeluruh.
- Browser di mesin ini: Chrome, Edge, Firefox. NVDA belum terpasang (Narrator ada). Safari tidak ada di Windows.

Keputusan user (5 Des):
1. **CSP: ukur dulu, lalu pilih.** Varian nonce dan varian statis diukur dengan angka sebelum memilih.
2. **Firefox dicek manual oleh user** dengan checklist dari saya; **Safari "belum dicek"**.
3. **Screen reader: user memasang NVDA** dan menjalankan skrip tes dari saya; saya mengecek pohon aksesibilitas di browser.

## Rancangan

### 1. Audit aksesibilitas
Standar: WCAG 2.2 AA.

Halaman: `/`, `/login`, `/dashboard`, `/transactions`, `/transactions/new`, `/transactions/[id]/edit`, `/budgets`, `/bills`, `/settings` (masih placeholder; audit penuhnya di task Kelola kategori), halaman 404 bawaan Next. Kondisi: data dimuat; dialog terbuka (tambah/ubah/hapus transaksi desktop, buat/ubah/hapus budget, tambah/ubah/hapus tagihan, bayar tagihan); toast tampil; bottom sheet di HP.

- **axe** (agent-browser `a11y`) di 390/1024/1440 × terang/gelap. Target 0 violation. Hasil `incomplete` diukur manual (seperti B7-1 di plan budget).
- **Keyboard**: urutan Tab sama dengan urutan visual; fokus selalu terlihat (termasuk tidak tertutup bottom nav); skip link; Esc menutup dialog dan fokus kembali ke pemicunya; tidak ada jebakan fokus; panah di grafik.
- **Reflow dan zoom**: lebar 320 px dan zoom 200% di 1280 (WCAG 1.4.10); `prefers-reduced-motion`; `forced-colors` (Windows High Contrast) sekilas.
- **Pohon aksesibilitas** (snapshot agent-browser): landmark, heading berurutan, nama tombol dan field, live region toast, `aria-busy`.
- **NVDA oleh user**: skrip 10–15 menit (landmark dan heading, form tambah transaksi + pesan error, dialog, toast Urungkan, grafik + "Lihat tabel", bayar tagihan). Hasil dicatat apa adanya.

Temuan masuk tabel (halaman, kriteria WCAG, dampak, usulan perbaikan). **User memilih temuan yang diperbaiki di task ini** sebelum ada perubahan kode.

### 2. CSP dan security headers
Header selain CSP (tidak bergantung pilihan CSP), dari satu modul murni `lib/security-headers.ts` yang dipakai `headers()` di `next.config.ts` untuk semua path, ditambah `poweredByHeader: false`:

| Header | Nilai | Alasan |
|---|---|---|
| `X-Content-Type-Options` | `nosniff` | Browser tidak menebak tipe file. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Path dan query (filter transaksi) tidak terkirim ke situs lain. |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), browsing-topics=()` | App tidak memakai fitur itu. |
| `X-Frame-Options` | `DENY` | Anti-clickjacking untuk browser lama (CSP `frame-ancestors` untuk yang baru). |
| `Cross-Origin-Opener-Policy` | `same-origin` | Jendela lain tidak bisa memegang referensi ke app. Login OAuth memakai redirect, bukan popup (dicek di browser). |
| `Strict-Transport-Security` | dicek dulu | Vercel sudah mengirimnya di domain `*.vercel.app`; dicek di preview apakah perlu ditulis sendiri. |

CSP dasar: `default-src 'self'; script-src 'self' …; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`. Di dev ditambah `'unsafe-eval'` (dipakai React untuk info debug). `upgrade-insecure-requests` hanya bila terbukti tidak merusak `next start` lewat http di lokal. Sebelum ditulis, dicek di kode apakah foto profil Google/GitHub (`users.image`) dirender; bila tidak (avatar = inisial), `img-src` tanpa domain luar.

**Spike pengukuran (keputusan user 1):**
- **Varian S (statis):** `script-src 'self' 'unsafe-inline'` lewat `next.config`. Semua halaman tetap statis/PPR.
- **Varian N (nonce):** nonce dibuat di `proxy.ts` (matcher diperluas ke semua halaman, kecuali `api`, `_next/static`, dan prefetch), `script-src 'self' 'nonce-…' 'strict-dynamic'`. Dicatat apakah build lolos dengan `cacheComponents` dan apakah halaman perlu `connection()`. Bila varian N tidak bisa jalan tanpa mematikan `cacheComponents`, itu sendiri hasilnya: dicatat, tanpa membongkar arsitektur.
- **Varian SRI (opsional, hanya bila murah):** `experimental.sri` + `script-src 'self'` tanpa `'unsafe-inline'`, untuk melihat apakah script inline Next ikut terblokir.
- **Ukuran:** build biasa; `npm run lighthouse` (`/`, `/login`) dan `npm run lighthouse:app` (empat halaman app), varian bergantian, minimal 6 run per halaman; TTFB lewat curl; jumlah pelanggaran CSP di console Chrome per halaman; status statis/dinamis per route dari output `next build`.
- **Aturan keputusan ditulis di sini dan di-commit sebelum mengukur (A3).** Usulan awal: varian N dipilih hanya bila (a) build dan semua alur berjalan, (b) Performance `/` dan `/login` tetap ≥ 90 dan median tidak turun lebih dari 3 poin, (c) 0 pelanggaran CSP; selain itu varian S. User memutuskan dari angka.
- Spike dikerjakan di working tree lalu dikembalikan ke HEAD (salinan varian di scratchpad, bukan `git stash`); hanya varian terpilih yang di-commit (A4).

**Test (dulu, merah lalu hijau, dengan mutation check):** `lib/security-headers.test.ts` (direktif wajib ada; dev memuat `'unsafe-eval'`, produksi tidak; `frame-ancestors 'none'`; `object-src 'none'`); test bahwa `headers()` di `next.config` memasang semuanya untuk semua path; bila varian N: test `proxy.ts` (nonce unik per request, CSP di header request dan response, path app tanpa cookie tetap diarahkan ke `/login`).

**Gerbang CI:** assertion Lighthouse `errors-in-console` (error) di `lighthouserc.cjs`, supaya pelanggaran CSP di `/` dan `/login` menggagalkan PR. Dicek dulu bahwa build sekarang lolos.

**Verifikasi:** `curl -I` di `next start` (`/`, `/login`, `/dashboard`, `/api/transactions`, satu file `/_next/static`); 0 pelanggaran CSP di console pada semua halaman dan alur (demo login, Google/GitHub sampai halaman provider, tambah/hapus/Urungkan, grafik, bayar tagihan, keluar) di dev **dan** `next start`; Lighthouse ulang (Best Practices tetap 100); preview Vercel sesudah push (header ada; toolbar Vercel di preview kemungkinan diblokir CSP, dicatat).

### 3. Cross-browser
- **Chrome dan Edge** otomatis (agent-browser; Edge lewat `--executable-path`): landing → demo → dashboard (grafik, "Lihat tabel") → tambah/ubah/hapus transaksi + filter di URL → budget → bayar tagihan → keluar, di 390 dan 1440, terang dan gelap. Perhatian khusus: `<dialog>` + kunci scroll `:has()`, `input type=date`, `select`, toast, pelanggaran CSP di console.
- **Firefox**: checklist untuk user (alur yang sama, ditambah hal khas Firefox: date picker, focus ring, backdrop `<dialog>`, scrollbar, font).
- **Safari: belum dicek** (tidak ada di Windows); ditulis di README.

### 4. Dokumen
- README: bagian baru **"Accessibility and security"** (Inggris, ringkas): standar (WCAG 2.2 AA), cara cek (jest-axe, axe di browser, keyboard, NVDA), hasil per halaman, browser yang dicek (Safari belum), header yang dipasang, alasan pilihan CSP dan batasannya. Checklist v0.3 "Accessibility audit" dicentang.
- AGENTS.md: satu baris tentang `lib/security-headers.ts` dan CSP (script/style inline baru harus lolos CSP).
- DESIGN.md hanya bila audit mengubah aturan desain.

## Langkah dan commit
Berhenti setelah tiap langkah dan tunggu "lanjut". Sebelum tiap commit: cek lengkap lewat `node` (typegen, tsc, eslint, prettier, full jest; exit code dicatat), `git status`, `git diff --stat`, centang + catatan di plan ini. Scope commit hanya dari scope-enum commitlint (atau tanpa scope).

- [x] A0. Cek awal (`git status`, `ListAgents`, port, proses node), `git fetch`, branch `chore/a11y-security-audit` dari develop terbaru. Plan ini; centang P6 di `2026-11-20-performance.md` (dipush `c3ddddb`, PR #27 → develop `1a47a3c`); catatan jadwal + task Kelola kategori di `docs/mvp-scope.md`. Commit `docs: plan the accessibility and security audit`
  - 5 Des: working tree bersih; `git fetch --prune` → develop = origin/develop `1a47a3c`; tidak ada proses `node`; port 3000/3002/3100 kosong; `ListAgents`: satu sesi Kleingeld lain (`kleingeld-e3`) idle, tidak menulis atau mengukur. Branch dibuat dari `1a47a3c`. Hanya dokumen yang berubah (Markdown dan `docs/` diabaikan Prettier), jadi tanpa jest/tsc.
- [ ] A1. Audit aksesibilitas (tanpa ubah kode): matrix axe, keyboard, reflow/zoom, pohon aksesibilitas; skrip NVDA untuk user. Tabel temuan di plan ini. **Stop: user memilih temuan yang diperbaiki.** Commit `docs: record the accessibility audit`
- [ ] A2. Perbaikan aksesibilitas yang dipilih: satu commit per perbaikan (`fix(ui)` atau scope fitur), test dulu + mutation check, browser 390/1024/1440 terang dan gelap. Dilewati bila tidak ada temuan.
- [ ] A3. Spike CSP (kode tidak di-commit): aturan keputusan final ditulis dan di-commit dulu; ukur varian S dan N (SRI bila murah); tabel angka di plan ini. **Stop: user memilih.** Commit catatan.
- [ ] A4. Header + CSP terpilih: test dulu, `lib/security-headers.ts`, `next.config.ts` (+ `proxy.ts` bila varian N), assertion `errors-in-console`, verifikasi curl/console/Lighthouse. Commit `feat: add a content security policy and security headers`
- [ ] A5. Cross-browser: Chrome + Edge otomatis, checklist Firefox untuk user; temuan diperbaiki (test dulu) atau dicatat. Commit perbaikan/catatan.
- [ ] A6. Dokumen + cek akhir: README, AGENTS.md; cek lengkap 2× (full jest), build dengan env dummy CI + `npm run lighthouse`, matrix axe ulang di `next start`, self-review `git diff develop...HEAD`. Commit `docs: summarize the accessibility and security audit`
- [ ] A7. Push hanya setelah user setuju; draf judul dan isi PR di scratchpad; user membuka PR ke develop dan squash-merge; cek CI (Lighthouse + artifact) dan header di preview Vercel. Catatan merge ditulis di branch berikutnya.

## Yang tidak dicek di task ini
- Safari (tidak ada di Windows).
- bfcache "Back dari Google" di browser biasa dan OAuth production: task 26 Nov.

## Catatan perbaikan
