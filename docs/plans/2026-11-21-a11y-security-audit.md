# Plan 21 Nov 2026: audit aksesibilitas, cross-browser, dan security headers (CSP)

Dikerjakan mulai 5 Des (jadwal bergeser; task dikerjakan berurutan).

**Status 5 Des:** branch `chore/a11y-security-audit` dari develop `1a47a3c`. A0 `3b5a103`. A1 `bb0c2cd` (temuan F1–F4). A2-F2 `c175fa6`, A2-F1 selesai. **Berikutnya: A2-F4** (fokus sesudah hapus + toast beraksi). Hasil NVDA dari user ditunggu sebelum A6.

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
- [x] A1. Audit aksesibilitas (tanpa ubah kode): matrix axe, keyboard, reflow/zoom, pohon aksesibilitas; skrip NVDA untuk user. Tabel temuan di plan ini. **Stop: user memilih temuan yang diperbaiki.** Commit `docs: record the accessibility audit`
  - 5 Des, build produksi `3b5a103` (`npm run build` exit 0; `/` dan `/_not-found` statis, halaman app ◐) di `next start -p 3000`, agent-browser (Chromium, axe-core 4.12.1). Engine AccessLint dari skill `accesslint-audit` tidak terpasang di sesi ini; axe lewat `agent-browser a11y`. Skrip dan log di scratchpad sesi (`a11y-matrix.sh`, `dialog-matrix.sh`, `tab-walk.sh`, `dialog-keys.sh`, `contrast.js`, `outline.js`, `forced-colors.mjs`). Demo login di awal (mereset data demo di Neon dev). Server dan browser ditutup sesudahnya (port 3000 kosong, tidak ada proses `node`).
  - **axe halaman** (10 path × 390/1024/1440 × terang/gelap = 60 kondisi, login demo): **0 violation di semua halaman app**. `/login` saat sudah login diarahkan ke `/dashboard`, jadi `/`, `/login`, dan redirect `/dashboard` → `/login?next=` diaudit juga dalam keadaan logout (sesi terpisah, 24 kondisi): 0 violation. **Satu-satunya violation: halaman 404 bawaan Next** (`landmark-one-main`, `region` ×2, moderate) di semua lebar dan tema (temuan F1).
  - **axe dialog** (6 kombinasi lebar × tema; 1024/1440: 11 keadaan dialog, yaitu tambah/ubah/hapus transaksi, buat/atur/hapus budget, tambah/ubah/hapus tagihan, bayar tagihan di `/bills` dan dashboard; 390: 8 dialog budget/tagihan, karena transaksi di HP memakai halaman): **0 violation**. Judul dialog yang terbuka dicatat dari `aria-labelledby` untuk memastikan dialog yang benar diaudit.
  - **"incomplete" color-contrast** (axe tidak bisa menilai, bukan pelanggaran) dipilah per alasan: teks hanya tanda "−" (nominal pengeluaran), teks SVG sumbu grafik (latar tidak bisa ditentukan), judul kartu budget di bawah tombol overlay (B7-1), paragraf di dialog yang sebagian menempel tepi area scroll, angka "0" yang terlalu pendek. Diukur dengan `contrast.js` (warna teks/fill vs latar opak terdekat) di `/dashboard`, `/transactions`, `/budgets`, `/bills`, dan dialog bayar: terang min **5,30:1**, gelap min **6,54:1** (sumbu grafik 6,10 / 7,48; teks `fg-muted` 5,73 / 7,48; prefix "Rp" 5,38 / 6,61). Semua ≥ 4,5:1.
  - **Keyboard, urutan Tab** (`tab-walk.sh`, `focus-probe.js`: nama, focus ring dari `outline`/`box-shadow`, posisi, tertutup elemen lain atau tidak via `elementFromPoint`): 1440 `/dashboard`, `/transactions`, `/budgets`, `/bills`; 390 `/dashboard`, `/transactions`, `/budgets`, `/bills`, `/settings`. Urutan = urutan visual (skip link → logo → nav → Keluar → aksi header → konten; di HP konten lalu bottom nav). Semua tab stop punya ring dan tidak ada yang tertutup bottom nav di 390. Chip tipe transaksi = satu tab stop (grup radio). **Kecuali grafik dashboard**: grafik tren punya 5 tab stop `<g>` tanpa nama, grafik kategori 3, masing-masing dengan kotak fokus (screenshot `a1-chart-g-focus.png`) (temuan F2).
  - **Dialog dengan keyboard** (`dialog-keys.sh`, 1440 dan 390; pemicu difokuskan lalu Enter): fokus awal di "Tutup", 14× Tab tidak pernah mendarat di halaman belakang (sesudah elemen terakhir fokus ke UI browser = `BODY`, perilaku native `<dialog>` modal yang membuat halaman belakang `inert`), Esc menutup, fokus kembali ke pemicu di semua 13 kasus, termasuk sheet hapus di `/transactions/[id]/edit` (390).
  - **Skip link**: Tab pertama di `/bills` → "Lewati ke konten", Enter → fokus `main#konten`, Tab berikutnya → "Tambah tagihan".
  - **Hapus lalu Urungkan dengan keyboard** (1440 `/transactions`): sesudah konfirmasi "Hapus", fokus jatuh ke `BODY` (baris pemicunya hilang), Tab berikutnya masuk ke baris sesudahnya ("Ubah Warteg"), bukan ke toast. Toast hilang sebelum "Urungkan" tercapai (Tab ke-12 di detik ke-12, toast sudah kosong) (temuan F4). Fokus ke `BODY` sesudah menghapus sudah tercatat di B5 (budget) dan T7 (tagihan) sebagai "known, not fixed".
  - **Reflow**: lebar 320 dan 640 (= zoom 200% di 1280) untuk `/`, `/dashboard`, `/transactions`, `/transactions/new`, `/budgets`, `/bills`, `/settings`, serta `/login` 320: `scrollWidth = clientWidth` di semua, tidak ada elemen `main` yang keluar layar (scroller tabel berlabel dikecualikan).
  - **Reduced motion**: dengan `prefers-reduced-motion: reduce`, `animate-spin` menjadi `spin 1e-05s x1` (aturan global `app/globals.css`).
  - **Struktur** (`outline.js`, 1440): tiap halaman satu `main`, nav "Navigasi utama", heading berurutan (h1 → h2 per bagian → h3 per item), bagian berlabel, live region `role="status"` (toast). Tabel transaksi punya caption "Daftar transaksi".
  - **`forced-colors: active`** (emulasi CDP, bukan Windows High Contrast asli; `forced-colors.mjs`, screenshot `a1-forced-*.png`): teks, border kartu, ikon, dan fokus tetap terlihat; **meter budget dan progres cicilan hilang total**, **swatch legenda grafik tren hilang** (batang SVG tetap berwarna, jadi pemasukan/pengeluaran tidak bisa dibedakan lewat legenda), **tombol primer ("Tambah transaksi", "Bayar", "Buat budget") tampil seperti teks biasa tanpa batas**, penanda bar nav aktif hilang (item aktif tetap tebal dan `aria-current`) (temuan F3).
  - **Belum dicek**: NVDA (oleh user, skrip di bawah), Windows High Contrast asli, panah keyboard di grafik dan isi tabel grafik (diuji di G5, tidak diulang), alur form dengan pesan error (diuji jest-axe per fitur).

  **Temuan A1:**

  | # | Halaman | Masalah | WCAG 2.2 | Dampak | Usulan perbaikan |
  |---|---|---|---|---|---|
  | F1 | 404 (URL tidak dikenal) | Halaman 404 bawaan Next: teks Inggris ("This page could not be found.") di dokumen `lang="id"`, tanpa `main`, tanpa tautan kembali | 3.1.1 Language of Page; 1.3.1 (axe `landmark-one-main`, `region`) | Sedang: pembaca layar membaca teks Inggris dengan suara Indonesia; pengguna buntu | `app/not-found.tsx` berbahasa Indonesia: skip link + `main#konten`, h1, tautan ke beranda dan Dashboard; test jest-axe |
  | F2 | `/dashboard` (Chrome, Edge) | Lapisan z-index Recharts (`<g>` portal) masuk urutan Tab: 5 tab stop tanpa nama di grafik tren, 3 di grafik kategori, masing-masing dengan kotak fokus. **Penyebab terbukti:** Chromium membuat `<g>` yang punya listener `focusin` bisa di-Tab, dan React memasang listener itu di setiap kontainer portal; di halaman uji minimal, `<g>` dengan listener masuk urutan Tab, `<g>` biasa dan `<g tabindex="-1">` tidak. **Recharts 3.11.3** (rilis 29 Nov) memperbaikinya dengan `tabIndex: -1` di `ZIndexPortal` (dicek di tarball); kita memakai 3.11.0 | 2.4.3 Focus Order; 4.1.2 Name, Role, Value | Tinggi untuk pengguna keyboard: 8 tab stop tak bermakna di dashboard | Upgrade `recharts` 3.11.0 → 3.11.3 (patch; changelog 3.11.1–3.11.3 dibaca dulu); test di jsdom tidak bisa meniru aturan Chromium, jadi bukti = tab-walk browser sebelum/sesudah + Lighthouse `/dashboard` |
  | F3 | Budget, Tagihan, Dashboard (High Contrast) | Dengan `forced-colors` meter budget, progres cicilan, dan swatch legenda hilang; tombol primer tanpa batas; bar nav aktif hilang | Bukan kegagalan AA langsung (informasi tetap ada di teks: persen, "7 dari 12"); terkait 1.4.11 Non-text Contrast di mode kontras tinggi | Sedang: pengguna High Contrast kehilangan meter dan sulit melihat tombol | Varian Tailwind `forced-colors:` (isi meter `CanvasText`, track berborder, swatch `forced-color-adjust-none`, tombol berborder `ButtonText`, bar nav aktif `Highlight`); dicek dengan emulasi + Windows High Contrast asli bila user bersedia |
  | F4 | `/transactions`, `/budgets`, `/bills` (hapus) | Sesudah hapus lewat keyboard, fokus jatuh ke `BODY` dan toast "Urungkan" (4 dtk) tidak bisa dicapai sebelum hilang | 2.2.1 Timing Adjustable; 2.4.3 Focus Order | Tinggi untuk pengguna keyboard/pembaca layar: Urungkan praktis tidak tersedia bagi mereka | Dua bagian, perlu keputusan user: (a) fokus sesudah hapus pindah ke tempat yang masuk akal (mis. tombol Ubah baris berikutnya, atau judul/caption daftar bila kosong); (b) toast yang punya aksi tidak hilang sendiri (tetap sampai ditutup, diganti toast lain, atau pindah halaman), atau durasinya dipanjangkan + pintasan keyboard |

  **Skrip NVDA untuk user** (NVDA 2024+ dari nvaccess.org, Chrome, `npm run dev` atau `next start`, lebar desktop; NVDA+Space = mode fokus/jelajah):
  1. `/`: tekan H beberapa kali → heading terbaca berurutan (h1 "Atur uang bulanan…", lalu bagian-bagian). D → landmark (banner, navigasi "Bagian halaman", main, contentinfo).
  2. `/login`: Tab → "Lewati ke konten", tombol "Masuk dengan akun demo" terbaca sebagai tombol. Enter → selama memuat terdengar status sibuk? Catat.
  3. `/dashboard`: H → "Dashboard", "Ringkasan bulan ini", "Tren bulanan", …; di "Tren bulanan" Tab ke grafik → kalimat ringkasan grafik terbaca; panah kiri/kanan → nilai bulan terbaca; "Lihat tabel" → T (lompat tabel) → baca baris dengan Ctrl+Alt+panah.
  4. `/transactions`: "Tambah transaksi" → dialog terbaca dengan judulnya; Simpan tanpa isi → pesan error tiap field terbaca saat fokus pindah; Esc → kembali ke tombol. Lalu hapus satu transaksi → apakah "Transaksi dihapus, Urungkan" terbaca otomatis? (F4: catat bisa/tidaknya mencapai Urungkan.)
  5. `/budgets`: Tab ke kartu → "Atur budget Makan" + nilai meter ("87 persen"?) terbaca? Catat apa yang terdengar.
  6. `/bills`: "Bayar Paket data" → dialog "Tandai sudah dibayar?" → Bayar → fokus pindah ke nama tagihan di "Sudah dibayar"; terbaca apa?
  7. Catat semua yang membingungkan, tidak terbaca, atau terbaca dua kali. Hasil cukup ditulis bebas per nomor.
- [ ] A2. Perbaikan aksesibilitas yang dipilih: satu commit per perbaikan (`fix(ui)` atau scope fitur), test dulu + mutation check, browser 390/1024/1440 terang dan gelap. Dilewati bila tidak ada temuan.
  - **Keputusan user (5 Des):** keempat temuan diperbaiki, urutan F2 → F1 → F4 → F3, **berhenti setelah tiap temuan**. F4: toast yang punya aksi tidak hilang sendiri (tetap sampai ditutup atau diganti toast lain; toast tanpa aksi tetap 4 dtk); sesudah hapus, fokus ke tombol Ubah item berikutnya, item sebelumnya bila yang dihapus terakhir, atau tombol "Tambah…" bila daftar kosong. F3 dibatasi: isi + track meter, swatch legenda, batas tombol, bar nav aktif.
  - [x] A2-F2. Tab stop lapisan grafik: `recharts` 3.11.0 → 3.11.3.
    - Release notes 3.11.1–3.11.3 (halaman tag GitHub, dibaca 5 Des): perbaikannya #8285 di 3.11.1 ("fix(zIndex): exclude ZIndexSvgPortal from tab order without focus ring"); tidak ada breaking change atau peer dependency baru; yang relevan untuk kita: #7898/#7894 (3.11.3, cara ukuran wadah pertama diukur), #8212 (3.11.3, panah + Alt/Ctrl/Meta dibiarkan ke browser; panah yang diteruskan grafik kategori tanpa modifier), beberapa perbaikan Tooltip, #8300 (3.11.2, `clsx` diganti helper internal). Lockfile: `recharts` 3.11.3, `clsx` 2.1.1 hilang, **`victory-vendor` 37.4.1 → 38.1.1** (paket d3 internal Recharts, tidak disebut di release notes; dicek visual di bawah). Semua `resolved` tetap `registry.npmjs.org`.
    - Test dulu: `features/dashboard/components/chart-tab-order.test.tsx` (kedua grafik: setiap `g[class^="recharts-zIndex-layer"]` punya `tabindex="-1"`, dengan guard jumlah lapisan > 0). jsdom tidak punya layout atau `ResizeObserver`, jadi test memberi ukuran 600×288 lewat `getBoundingClientRect`, `clientWidth`/`clientHeight`, dan `ResizeObserver` palsu, hanya di file ini (3.11.0 mengukur dengan `getBoundingClientRect`, 3.11.3 dengan `clientWidth`; tanpa ukuran guard-nya merah "Received: 0"). Di 3.11.0: merah karena alasan yang benar (lapisan ada, `tabindex` null) di kedua grafik. Sesudah upgrade: 2/2 hijau. Mutation check: `tabIndex: -1` dihapus sementara dari `node_modules/recharts/lib/zIndex/ZIndexPortal.js` → 2/2 merah; file dikembalikan dari salinan scratchpad, `cmp` identik.
    - Cek (`check.ps1`): typegen, tsc, eslint, prettier, jest semua exit 0; 112 suite / 1131 test (1129 + 2), 0 baris `console.error`.
    - Browser (build produksi, `next start -p 3000`, login demo): tab-walk `/dashboard` 1440 dan 390 → tiap grafik **satu** tab stop (`svg` berlabel), 8 tab stop `<g>` hilang. Panah: tren ArrowLeft → "Juli 2026", ArrowRight → Agustus, September, Oktober; kategori fokus → Tagihan, ArrowDown → Makan, ArrowUp → Tagihan; `scrollY` tetap 0. 390/1024/1440 × terang/gelap: ukuran SVG tren 316×256 / 670×256 / 510×256, kategori 316×239 / 670×239 / 510×239, 11 tick dan 11 batang tren, 5 batang kategori di semua kombinasi; axe 0 violation di keenamnya; screenshot `f2-dashboard-*.png` (1440 terang sama dengan screenshot sebelum upgrade `a1-chart-g-focus.png`: posisi batang, tick 0–12 jt, label "3,3 jt").
    - Lighthouse (`npm run lighthouse:app`, satu putaran, 3 run per halaman; exit 1 karena budget halaman app, sama seperti README): median `/dashboard` Perf 66 (4 Des: 70), LCP 3796 ms, TBT 729 ms (569); `/transactions` 89 (89), TBT 453 (439); `/budgets` 84 (86), TBT 274 (238); `/bills` 85 (86), TBT 262 (235); CLS 0, Accessibility 100, Best Practices 100 di semua; 0 run teralihkan. `/budgets` dan `/bills` tidak memuat Recharts tetapi TBT-nya juga naik ±30 ms, jadi sebagian selisih kemungkinan noise mesin; kenaikan `/dashboard` lebih besar dan **belum dibuktikan** dengan pengukuran bergantian (≥6 run per versi). Diukur ulang di A6 dengan protokol itu sebelum angka README diganti.
  - [x] A2-F1. Halaman 404 (`app/not-found.tsx`).
    - Docs dibaca: `03-api-reference/03-file-conventions/not-found.md` (root `app/not-found` menangani semua URL yang tidak cocok dan ikut dikirim dengan setiap route, jadi Server Component + `Link` saja; mendukung `metadata`; Next menambah `noindex`). `global-not-found` tidak dipakai (eksperimental, hanya perlu bila root layout lebih dari satu).
    - Halaman: `main#konten` (target skip link seperti halaman lain), logo → `/`, "404", h1 "Halaman tidak ditemukan", penjelasan, tombol "Buka Dashboard" (`buttonClasses()`), tautan "Kembali ke beranda"; `metadata.title` "Halaman tidak ditemukan". Tanpa skip link, karena sebelum h1 hanya ada satu tautan (logo).
    - Test dulu: `app/not-found.test.tsx` (4: h1 + judul Indonesia, `main#konten` berisi h1, dua tautan dan href-nya, jest-axe). Merah dulu (modul belum ada), lalu 4/4 hijau. Mutation check (salinan scratchpad, dikembalikan, `cmp` identik): M1 `<main>` → `<div>` → hanya test landmark merah; M2 judul Inggris → hanya test bahasa merah; M3 "Buka Dashboard" → "Dashboard" → hanya test tautan merah.
    - Cek (`check.ps1`) run 1: typegen, tsc, eslint, prettier exit 0; **jest exit 1**: 2 test grafik "with the server's data" (`monthly-trend.test.tsx`, `category-breakdown.test.tsx`) melewati `CHART_LOAD_TIMEOUT` 20 dtk, di dua worker sekaligus. Kedua file sendirian: 20/20 hijau (`monthly-trend` 10 test ±4 dtk). Run 2: semua exit 0, 113 suite / 1135 test (1131 + 4), 0 `console.error`. Run 3 (`--json`): 0 gagal; test itu 3377 ms (kategori) di full run, test paling lambat 6219 ms (PGlite). Penyebab run 1 **belum terbukti** (dugaan: mesin tersendat sesaat, karena dua worker macet bersamaan dan durasi normalnya ±3,4 dtk); tidak terulang di 3 full run lain hari ini (cek F2, run 2, run 3). Kode tidak diubah; dipantau di run berikutnya, dan bila terulang diselidiki tersendiri.
    - Browser (build produksi, `next start -p 3000`): `/halaman-tidak-ada` dan `/transaksi` → **404**; HTML berisi `<title>Halaman tidak ditemukan · Kleingeld</title>`, `<meta name="robots" content="noindex"/>`, `lang="id"`. `/dashboard/salah` tanpa login → 307 ke `/login?next=…` (proxy, sesuai aturan yang ada); dengan login demo → halaman 404 tanpa shell app, "Buka Dashboard" → `/dashboard`. 390/1024/1440 × terang/gelap: axe 0 violation (sebelumnya `landmark-one-main` + `region`), tanpa scroll horizontal, Tab: logo → "Buka Dashboard" → "Kembali ke beranda", semua dengan ring; screenshot `f1-404-*.png`. Tema tersimpan `dark` dengan OS terang → `data-theme="dark"`, latar `rgb(15, 19, 18)`.
  - [ ] A2-F4. Fokus sesudah hapus + toast beraksi tidak hilang sendiri.
  - [ ] A2-F3. `forced-colors`.
- [ ] A3. Spike CSP (kode tidak di-commit): aturan keputusan final ditulis dan di-commit dulu; ukur varian S dan N (SRI bila murah); tabel angka di plan ini. **Stop: user memilih.** Commit catatan.
- [ ] A4. Header + CSP terpilih: test dulu, `lib/security-headers.ts`, `next.config.ts` (+ `proxy.ts` bila varian N), assertion `errors-in-console`, verifikasi curl/console/Lighthouse. Commit `feat: add a content security policy and security headers`
- [ ] A5. Cross-browser: Chrome + Edge otomatis, checklist Firefox untuk user; temuan diperbaiki (test dulu) atau dicatat. Commit perbaikan/catatan.
- [ ] A6. Dokumen + cek akhir: README, AGENTS.md; cek lengkap 2× (full jest), build dengan env dummy CI + `npm run lighthouse`, matrix axe ulang di `next start`, self-review `git diff develop...HEAD`. Commit `docs: summarize the accessibility and security audit`
- [ ] A7. Push hanya setelah user setuju; draf judul dan isi PR di scratchpad; user membuka PR ke develop dan squash-merge; cek CI (Lighthouse + artifact) dan header di preview Vercel. Catatan merge ditulis di branch berikutnya.

## Yang tidak dicek di task ini
- Safari (tidak ada di Windows).
- bfcache "Back dari Google" di browser biasa dan OAuth production: task 26 Nov.

## Catatan perbaikan
