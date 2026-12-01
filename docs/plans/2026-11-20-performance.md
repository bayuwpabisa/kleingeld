# Plan 20 Nov 2026: Optimasi performa (Lighthouse, dynamic import grafik, next/image + next/font, caching, bundle analyzer)

Dikerjakan mulai 1 Des (jadwal bergeser; task dikerjakan berurutan).

**Status 2 Des:** branch `feature/performance` (dari develop `03e41fb`, belum dipush): P0 `874a21c`, P1 `427e32b`, P2 (commit `docs: record the performance baseline`); berikutnya P3a, sesudah user memilih urutan P3 (lihat hasil P2).

**Tujuan:** keenam halaman (`/`, `/login`, `/dashboard`, `/transactions`, `/budgets`, `/bills`) mendapat skor Performance **≥ 90 di Lighthouse mobile** pada `next start` lokal, dan setiap PR dijaga oleh gerbang Lighthouse di CI untuk halaman publik.

**Arsitektur:** Lighthouse CI (`@lhci/cli`) dengan satu `lighthouserc.cjs` (budget sebagai konstanta bernama, median 3 run). Script `scripts/lighthouse.ts` (dijalankan dengan `tsx`, seperti `db/seed.ts`) menyalakan `next start` sendiri di port 3100, untuk halaman app masuk sebagai demo dan meneruskan cookie sesi ke Lighthouse, lalu memastikan tidak ada halaman yang dialihkan ke `/login`. Perbaikan performa hanya dibuat berdasarkan hasil ukur (baseline dulu), masing-masing dengan angka sebelum/sesudah.

**Stack:** `@lhci/cli` (dependency dev baru), `next analyze` (bawaan Next 16.4, tanpa dependency), `next/dynamic` (hanya jika ukuran membuktikan manfaatnya).

## Context
Task jadwal 20 Nov: **Optimasi performa: Lighthouse, dynamic import grafik, next/image + next/font, caching/revalidate, bundle analyzer → "Lighthouse mobile ≥90"**. `docs/mvp-scope.md` baris 48 menjadikan "Lighthouse mobile ≥ 90" syarat kualitas v1. Audit a11y, cross-browser, dan security headers (CSP) adalah task 21 Nov, **bukan** task ini.

Sebelum task ini: PR #26 (tagihan) di-squash ke `develop` (`03e41fb`, 30 Nov). Keadaan repo (dicek 1 Des):
- **next/font sudah dipakai**: `app/layout.tsx` memuat Geist lewat `next/font/google` (self-hosted saat build). Cukup dicek di laporan, tidak perlu dibangun.
- **next/image tidak ada yang bisa dipakai**: tidak ada `public/`, tidak ada `<img>` (grep `<img\|next/image` di `app components features lib`: 0 baris). Preview di landing digambar dengan HTML (`components/landing/dashboard-preview.tsx`). Dicatat, tidak dipaksakan.
- **Recharts diimpor statis** di `features/dashboard/components/monthly-trend-chart.tsx` dan `category-breakdown-chart.tsx` (dipakai `monthly-trend.tsx` dan `category-breakdown.tsx`). Grafik di-render di server (G4: ukuran lewat `className`).
- **Caching**: `next.config.ts` memakai `cacheComponents` + `partialPrefetching`; `revalidate` tidak berlaku di mode ini. Halaman app per user (◐, shell statis + data di-stream), landing dan login statis. TanStack: `staleTime` 30 detik (`lib/query-client.ts`), kategori 5 menit (`features/categories/api/use-categories.ts`).
- **Bundle analyzer**: `npx next analyze --output --snapshot <nama>` dan `next analyze export` (docs `node_modules/next/dist/docs/01-app/02-guides/package-bundling.md`).
- Chrome 158 terpasang di `C:\Program Files (x86)\Google\Chrome\Application\chrome.exe` (dari `agent-browser doctor`; Koreksi P1-2: awalnya saya tulis "tidak terpasang"). Healthcheck LHCI menemukannya sendiri; `CHROME_PATH` hanya perlu kalau Chrome tidak terpasang.
- CI (`.github/workflows/ci.yml`): satu job `ci` (check wajib di ruleset) dengan lint, typecheck, test, format, build (env dummy). Di CI tidak ada database.

Keputusan user (1 Des):
- **LHCI + gerbang CI**: `@lhci/cli` sebagai devDependency, `lighthouserc.cjs`, median 3 run, mobile. Setiap PR dijaga di GitHub Actions untuk `/` dan `/login` (CI tidak punya database). Halaman app diukur lokal dengan cookie demo lewat config yang sama.
- **Target: keenam halaman ≥ 90 pada `next start` lokal** dengan Neon dev. Produksi (Vercel) diukur ulang sesudah rilis v0.3; angkanya dicatat saja.
- **Grafik: ukur dulu.** Dynamic import hanya dipakai kalau `next analyze` + Lighthouse menunjukkan Recharts memberatkan load pertama `/dashboard` dan angkanya membaik; angka sebelum/sesudah dicatat dalam kedua kasus.

Keputusan saya (bisa dikoreksi user):
- **Gerbang CI masuk job `ci` yang sudah ada** (langkah sesudah Build, memakai hasil build yang sama), bukan job atau workflow baru: tidak build dua kali, dan ruleset tidak perlu diubah karena check wajibnya tetap `ci`. `timeout-minutes` 15 → 20.
- **Budget** (dari skill `frontend-lighthouse`, semuanya `error` kecuali INP): Performance ≥ 0,9; Accessibility ≥ 0,95; Best Practices ≥ 0,9; SEO ≥ 0,95; LCP ≤ 2500 ms; CLS ≤ 0,1; TBT ≤ 200 ms (pengganti INP di lab); `interaction-to-next-paint` ≤ 200 ms `warn`. Budget hanya dilonggarkan dengan alasan yang dicatat; kalau satu halaman tidak bisa mencapai 90 karena hal di luar kode (misal latensi Neon dari mesin lokal), saya berhenti dan bertanya, tidak menurunkan angka sendiri.
- **Server dinyalakan oleh script, bukan oleh `startServerCommand` LHCI**, karena cookie demo hanya bisa didapat sesudah server menyala. `next start` dijalankan langsung lewat `node node_modules/next/dist/bin/next` (bukan `npm`), supaya mematikan child-nya benar-benar mematikan Next (gotcha 12 Nov: `npm run dev` meninggalkan child Node).
- `BETTER_AUTH_URL=http://localhost:3100` diberikan script ke server itu (gotcha T9-3: port lain → 403 `INVALID_ORIGIN` saat masuk demo).
- Masuk demo = `POST /api/auth/sign-in/demo`, yang **mereset data demo di Neon dev** (sama dengan klik "Coba akun demo"). Dicatat di AGENTS.md.
- Laporan Lighthouse tidak di-commit: `.lighthouseci/` masuk `.gitignore` (Prettier 3 ikut membaca `.gitignore`, lihat baris pertama `.prettierignore`); di CI diunggah sebagai artifact.
- Caching tidak menambah `use cache` untuk data user: data per user dan berubah setelah setiap mutation, shell statis sudah ada (◐). Yang dikerjakan: audit header (`/_next/static` harus `immutable`; GET `/api/*` tidak boleh bisa di-cache publik) dan penjelasan di README.

## Global Constraints
- Satu sumber budget: `lighthouserc.cjs`, setiap budget konstanta bernama dengan satuan (`LCP_BUDGET_MS`) + komentar; tidak ada angka lepas di `assertions`.
- `aggregationMethod: "median-run"`, `numberOfRuns: 3`, preset mobile bawaan Lighthouse.
- Selalu mengukur build produksi (`next build` → `next start`), tidak pernah `next dev`. Tidak ada `next dev`, agent-browser, atau Lighthouse lain yang jalan bersamaan saat mengukur atau menjalankan full jest (aturan 8).
- Dependency baru hanya `@lhci/cli` (devDependency). `package-lock.json` hanya boleh me-resolve `registry.npmjs.org`.
- Setiap perbaikan performa: penyebab dibuktikan dulu (aturan 12), angka median sebelum/sesudah dicatat, test untuk perilaku yang berubah, dicek di browser 390/1024/1440 terang/gelap.
- Bahasa: dokumen Indonesia, README Inggris; teks UI Indonesia.

## Review Focus
1. **Cookie gagal → Lighthouse mengukur `/login`.** Tanpa sesi, `proxy.ts` mengalihkan `/dashboard` ke `/login?next=`, dan skornya hijau palsu. Harapan: script berhenti dengan exit ≠ 0 dan menyebut URL yang dialihkan. Dijaga di P1 oleh `wrongFinalUrls` (test) dan cek `GET /api/auth/get-session` dengan cookie itu sebelum Lighthouse jalan (bukan `GET /dashboard`, lihat P1-1).
2. **Mengukur server atau build yang salah.** Kalau port 3100 sudah dipakai (server lama), angka berasal dari versi lama. Harapan: script menolak jalan dan menyebut portnya. Dicek di P1 (verifikasi manual dengan server sengaja dinyalakan dulu).
3. **Dynamic import grafik menggeser layout atau mematikan alternatif aksesibel.** Placeholder harus setinggi `CHART_CONTENT_HEIGHT`, figcaption ringkasan dan "Lihat tabel" tetap ada sebelum chunk Recharts tiba. Harapan: CLS tetap ≤ 0,1 dan tabel bisa dibuka sebelum grafik muncul. Test di P3a (hanya jika dynamic import dipakai).
4. **Masuk demo ditolak (403/429).** Origin salah atau rate limit 5/menit. Harapan: script menampilkan status dan isi error, tidak lanjut mengukur. Dicek di P1.
5. **Laporan atau server tertinggal merusak CI.** `.lighthouseci/` ikut `prettier --check`, atau server tidak mati sehingga job menggantung. Harapan: `format:check` tetap hijau sesudah run lokal, server selalu dimatikan di `finally`. Dicek di P1 (format:check sesudah run) dan P4 (job CI selesai dalam batas waktu).

## Rancangan

### Tooling
- `lighthouserc.cjs` (root): `PORT = 3100`, `PUBLIC_PATHS = ["/", "/login"]`, `APP_PATHS = ["/dashboard", "/transactions", "/budgets", "/bills"]`; `LHCI_PAGES=app` memilih `APP_PATHS`, selain itu `PUBLIC_PATHS`. `collect.settings.extraHeaders` = `{ Cookie: process.env.LHCI_COOKIE }` hanya jika variabelnya ada; `chromeFlags: "--no-sandbox"` hanya jika `process.env.CI`. `onlyCategories` = performance, accessibility, best-practices, seo. `upload.target: "filesystem"`, `outputDir: "./.lighthouseci"`. Tanpa `startServerCommand`.
- `scripts/lighthouse-checks.ts` (murni, diuji Jest):
  - `sessionCookieFrom(setCookie: string[]): string | null`: mengambil cookie `better-auth.session_token` (juga dengan prefix `__Secure-`) sebagai `"nama=nilai"`, tanpa atribut.
  - `wrongFinalUrls(results: { requestedUrl: string; finalUrl: string }[]): string[]`: URL yang berakhir di tempat lain (bandingkan `pathname`, abaikan query `next`).
- `scripts/lighthouse.ts` (`tsx`): (1) tolak kalau `http://localhost:3100` sudah menjawab; (2) spawn `node node_modules/next/dist/bin/next start -p 3100` dengan `BETTER_AUTH_URL=http://localhost:3100`; tunggu `/` menjawab 200 (batas 120 detik); (3) dengan `--app`: `POST /api/auth/sign-in/demo` dengan header `Origin: http://localhost:3100`, cookie dari `sessionCookieFrom`, lalu `GET /api/auth/get-session` dengan cookie itu harus mengembalikan objek dengan `user` (P1-1); (4) jalankan CLI LHCI lewat `node` (path diambil dari field `bin` di `node_modules/@lhci/cli/package.json`, dibaca saat P1, bukan ditebak) dengan `autorun --config=./lighthouserc.cjs` dengan `LHCI_PAGES` dan `LHCI_COOKIE`; (5) baca `.lighthouseci/*.json` (field `requestedUrl` dan `finalDisplayedUrl` dari LHR), gagal kalau `wrongFinalUrls` tidak kosong; (6) matikan server di `finally` (Windows: `taskkill /PID <pid> /T /F`, lainnya `kill`). Exit code = gabungan LHCI dan cek URL.
- `package.json`: `"lighthouse": "tsx scripts/lighthouse.ts"`, `"lighthouse:app": "tsx scripts/lighthouse.ts --app"`. Keduanya butuh `npm run build` sebelumnya.
- `.gitignore`: `.lighthouseci/`.

### Ukur
- Baseline (P2) dan hasil akhir (P5): keenam halaman, median 3 run, dicatat dalam tabel di plan ini (Performance, Accessibility, Best Practices, SEO, LCP, TBT, CLS, elemen LCP), plus audit yang gagal.
- `npx next analyze --output --snapshot baseline` lalu `next analyze export --snapshot baseline > <scratchpad>/bundle-baseline.jsonl`; script scratchpad menjumlahkan byte JS klien per route dan 10 modul terbesar `/dashboard`. Sama untuk snapshot `final` di P5.

### Perbaikan (hanya yang terbukti dari ukuran)
- **P3a Recharts** dipakai jika: modul `recharts` (dan dependency-nya) ada di JS klien load pertama `/dashboard` **dan** Lighthouse `/dashboard` menyebutnya di "Reduce unused JavaScript" atau TBT > 0. Bentuk: `next/dynamic` hanya untuk `MonthlyTrendChart` dan `CategoryBreakdownChart` di `monthly-trend.tsx` / `category-breakdown.tsx`; `loading` = placeholder setinggi `CHART_CONTENT_HEIGHT` (dari `components/chart-card.tsx`); figcaption, ringkasan, dan `ChartTable` tetap statis. Dua varian diukur (default SSR vs `ssr: false`); dipakai yang lebih baik, dicatat keduanya. Jika tidak terbukti: tidak diubah, angka dan alasannya dicatat.
- **P3b audit lain yang gagal** (render-blocking, elemen LCP, CLS, TBT hidrasi, font): satu sub-langkah per penyebab yang terbukti, masing-masing commit sendiri.
- **Font**: dicek `font-display` dan preload Geist di laporan; diubah hanya jika audit gagal.
- **Caching**: `curl -I` di `next start`: `/_next/static/...` → `public, max-age=31536000, immutable`; GET `/api/transactions` (dengan cookie) → tidak `public`. Hasil ke tabel; perubahan hanya jika salah.

## Langkah dan commit
Setiap langkah: berhenti sesudahnya dan tunggu "lanjut" dari user.

- [x] P0. Branch `feature/performance` + plan ini + catatan di bawah T9 `docs/plans/2026-11-19-bills.md`: "Dipush 2026-11-30 (`0b1a14e`), PR #26 → develop `03e41fb`". Commit `docs: plan the performance task`
- [x] P1. Tooling Lighthouse. Commit `chore(deps): add lighthouse ci`
  - **Hasil (1 Des):** `@lhci/cli` 0.16.1 (Lighthouse 13.6.0); `package-lock.json` 1.271 `resolved`, semuanya `registry.npmjs.org`; `npm audit` sebelum dan sesudah sama: 28 moderate, 0 high/critical, tidak ada dari `@lhci`/`lighthouse`. Path CLI dari `bin` = `./src/cli.js`.
  - Test merah dulu (modul `./lighthouse-checks` belum ada), lalu 5 test hijau. Mutation check: `wrongFinalUrls` selalu `[]` → 1 dari 5 merah (satu-satunya test yang mengharapkan daftar tidak kosong, "reports a page that was sent to the login page"); file dipulihkan dari salinan scratchpad (hash `9bc2fac` sama).
  - `npm run build` (`.env.local`) exit 0. `/` ○ (statis); catatan untuk P2: `/login` ◐ (bukan ○).
  - `npm run lighthouse` exit 0: `/` Performance 98–99, `/login` 97–99; Accessibility/Best Practices/SEO 100; satu run `/login` TBT 200 ms (tepat di budget). `interaction-to-next-paint` selalu "warning auditRan 0": audit itu tidak jalan di mode navigasi, jadi peringatannya muncul di setiap run (dibiarkan sesuai skill, dicatat).
  - `npm run lighthouse:app`: 4 halaman × 3 run diukur di URL-nya sendiri (`finalDisplayedUrl` sama), exit 1 karena assertion gagal = baseline kasar (Performance 71–97, LCP sampai 4,4 dtk, TBT 208–664 ms). Angka resmi baseline diambil di P2.
  - Review Focus 1: cookie dirusak sementara → versi pertama lolos cek awal dan baru tertangkap `wrongFinalUrls` sesudah Lighthouse jalan (P1-1); sesudah perbaikan → "The demo session cookie does not give a session", exit 1, tanpa menjalankan Lighthouse. Review Focus 2: port 3100 diisi server sementara → "Port 3100 is already in use…", exit 1. Review Focus 4: Origin salah ternyata **tetap diterima** (request tanpa cookie tidak dicek Origin-nya oleh Better Auth; Lighthouse jalan penuh); jalur error dicek dengan URL sign-in yang salah → "Demo sign-in failed: 404", exit 1. Review Focus 5: `prettier --check .` exit 0 dengan `.lighthouseci/` berisi laporan, `git status` tidak menampilkannya; port 3100 kosong (`netstat`) sesudah setiap run. Semua mutasi dipulihkan dari salinan scratchpad (hash `74ef3a5`, grep sisa mutasi 0).
  - Cek: typegen, tsc, eslint `--max-warnings=0`, prettier, full jest semua exit 0; 109 suite / 1127 test (1122 + 5), 0 baris `console.error`.
  - Data demo Neon dev di-seed ulang oleh setiap `lighthouse:app` (5 kali hari ini).
  - `npm i -D @lhci/cli`; cek `package-lock.json` hanya `registry.npmjs.org`; `npm audit` sebelum/sesudah dicatat.
  - Test dulu (merah, modul belum ada) `scripts/lighthouse-checks.test.ts` (`@jest-environment node`; `jest.config.mjs` tidak mengatur `testMatch`, jadi pola bawaan Jest sudah mencakup `scripts/`):
    - `sessionCookieFrom` → `"better-auth.session_token=abc.def"` dari `["better-auth.session_data=x; Path=/", "better-auth.session_token=abc.def; Path=/; HttpOnly; SameSite=Lax"]`; prefix `__Secure-` ikut; tanpa cookie sesi → `null`; array kosong → `null`.
    - `wrongFinalUrls` → `[]` untuk `/dashboard` → `/dashboard`; `["http://localhost:3100/dashboard"]` untuk `/dashboard` → `/login?next=%2Fdashboard`; query di URL akhir yang sama path-nya tidak dianggap salah.
  - Implementasi `lighthouse-checks.ts`, `lighthouse.ts`, `lighthouserc.cjs`, script npm, `.gitignore`. Mutation check: `wrongFinalUrls` selalu `[]` → test redirect merah.
  - Verifikasi: `npm run build` (env `.env.local`), `npm run lighthouse` → 2 URL × 3 run, exit sesuai assertion; `npm run lighthouse:app` → 4 URL, `finalDisplayedUrl` = URL yang diminta. Review Focus 1: jalankan `--app` dengan cookie sengaja dirusak (variabel debug sementara di scratchpad, bukan di kode) → exit ≠ 0 dengan URL `/login`. Review Focus 2: nyalakan `next start -p 3100` dulu → script menolak. Review Focus 5: `npm run format:check` exit 0 sesudah run; port 3100 kosong sesudah script selesai (`netstat`). Lint, typecheck, full jest.
- [x] P2. Baseline. Commit `docs: record the performance baseline`
  - **Hasil (2 Des).** Urutan: `next analyze --output --snapshot baseline` → `npm run build` (`.env.local`, exit 0) → `npm run lighthouse` (exit 0) → `npm run lighthouse:app` (exit 1, assertion gagal) → `curl` header. Tidak ada `next dev`/browser lain yang jalan; port 3100 tidak LISTENING sesudah setiap run (`netstat`). Data demo Neon dev di-seed ulang 2× (`lighthouse:app` dan cek header). Laporan disalin ke scratchpad sesi (bukan repo), diringkas dengan script scratchpad `lhr-summary.mjs` / `lhr-detail.mjs` / `bundle-summary.mjs`.
  - **Tabel baseline** (median run = run tengah menurut skor Performance; LCP/TBT dari simulasi Lantern, mobile):

    | Halaman | Perf (3 run) | Perf | A11y | BP | SEO | FCP | LCP | TBT | CLS | Elemen LCP |
    |---|---|---|---|---|---|---|---|---|---|---|
    | `/` | 99/98/99 | 99 | 100 | 100 | 100 | 762 | 762 | 139 | 0 | paragraf intro hero (`p.max-w-prose`) |
    | `/login` | 99/97/98 | 98 | 100 | 100 | 100 | 759 | 759 | 162 | 0 | "Pakai akun Google atau GitHub…" |
    | `/dashboard` | 78/78/87 | **78** | 100 | 100 | 100 | 915 | **3695** | **446** | 0 | angka ringkasan bulan "−Rp2.581.000" (bagian yang di-stream) |
    | `/transactions` | 90/90/85 | 90 | 100 | 100 | 100 | 914 | 914 | **409** | 0 | subjudul header "Semua pemasukan dan pengeluaranmu." (shell statis) |
    | `/budgets` | 80/81/97 | **81** | 100 | 100 | 100 | 920 | **4164** | **276** | 0 | angka ringkasan "Rp7.570.000" (di-stream) |
    | `/bills` | 80/97/77 | **80** | 100 | 100 | 100 | 923 | **4313** | **268** | 0 | angka ringkasan "Rp1.530.000" (di-stream) |

    Waktu dalam ms. Yang di bawah budget: Performance 4 halaman app (kecuali `/transactions` tepat 90), LCP `/dashboard`, `/budgets`, `/bills`, TBT keempat halaman app. A11y/BP/SEO 100 di semua halaman; CLS 0 di semua run.
  - **Audit gagal** (median run): semua halaman: `render-blocking-insight` (satu CSS Tailwind, estimasi 40–150 ms), `legacy-javascript-insight` (14 KiB, polyfill bawaan Next), `network-dependency-tree-insight`, `unused-javascript`. Halaman app tambahan: `total-blocking-time`, `max-potential-fid`, `interactive` (4,1–4,3 dtk), `bf-cache` (halaman ◐ dikirim `Cache-Control: no-store` oleh Next), `/dashboard` dan `/transactions` `mainthread-work-breakdown` (2,4 dtk) dan `bootup-time` (`/dashboard` 1,5 dtk), `forced-reflow-insight` di `/login`, `/dashboard`, `/budgets`. Font: `font-display-insight` lolos di semua halaman (Geist lewat `next/font`, tidak perlu diubah).
  - **Temuan 1 – LCP bimodal di halaman dengan ringkasan yang di-stream.** Elemen LCP sama di run cepat dan lambat. Bedanya waktu LCP *teramati* (tanpa throttling): kalau angka ringkasan sudah ada di paint pertama (LCP teramati = FCP, 309–353 ms), LCP Lantern 917–919 ms; kalau angka itu baru tampil di paint berikutnya (LCP teramati 431–887 ms, 133–360 ms sesudah FCP), Lantern menggantungkannya pada script dan CPU sebelumnya → 3648–4333 ms. Terjadi di 6 dari 9 run `/dashboard`, `/budgets`, `/bills`; `/transactions` (elemen LCP di shell) selalu 914–925 ms. Di `/budgets` dan `/bills` dokumen sudah selesai diterima jauh sebelum angka itu tampil (mis. `/budgets` docEnd 88 ms, LCP teramati 666 ms), jadi di sana penyebabnya bukan latensi Neon; di `/dashboard` dokumen lebih lama (docEnd 548–1042 ms di run lambat), jadi di sana latensi data mungkin ikut berperan. **Dugaan (belum dibuktikan):** React menahan reveal Suspense boundary yang sudah selesai sampai paint berikutnya, sehingga angka tampil sesudah script mulai jalan.
  - **Temuan 2 – Recharts.** `next analyze`: `recharts` 274,6 kB / 120,7 kB gzip (23,2% JS klien `/dashboard`, terbesar kedua sesudah `next` 205,4 kB gzip); ditambah d3-* ~21 kB, `decimal.js-light` 5,4 kB, `es-toolkit` 9,5 kB gzip. JS klien (analyzer, gzip): `/` 254,8 kB, `/login` 255,9, `/dashboard` 519,8, `/transactions` 340,0, `/budgets` 338,5, `/bills` 341,8. Chunk Recharts (`1qcf__354rgd8.js`, 115 kB transfer) direferensikan di HTML `/dashboard` (2×), jadi termasuk load pertama; Lighthouse: 55,3 kB tidak terpakai di `/dashboard`. Chunk yang sama **juga diunduh di `/transactions`, `/budgets`, `/bills`** (prioritas Low, mulai 427–552 ms, 115,0 kB tidak terpakai) padahal HTML halaman itu tidak mereferensikannya (`curl` + `grep`: 0). Dugaan: prefetch link "Dashboard" di navigasi (belum dibuktikan; initiator tidak ada di LHR).
  - **Temuan 3 – TBT dari hidrasi.** Long task terbesar di semua halaman app berasal dari chunk react-dom (`01t2i9pe5vz2-.js`, script eval 592–1273 ms di mobile throttling; `/dashboard` paling berat). Chunk zod (`2ns5dz2-z3c_a.js`, 36 kB transfer, 21,9–25,7 kB tidak terpakai) dimuat di setiap halaman app; dugaan: form transaksi (`TransactionDialogs` di `app/(app)/layout.tsx`) ikut di bundle setiap halaman (belum dibuktikan).
  - **Caching** (`curl -I`, `next start`): `/_next/static/chunks/*.js`, CSS, dan font `/_next/static/media` → `public, max-age=31536000, immutable` ✔. `/` → `s-maxage=31536000`, `x-nextjs-cache: HIT` (statis). `/login` dan keempat halaman app → `private, no-cache, no-store, max-age=0, must-revalidate`. GET `/api/transactions`, `/summary`, `/api/categories`, `/api/budgets`, `/api/bills` (dengan cookie) → 200 **tanpa** header `Cache-Control` (tidak `public`, jadi lolos kriteria; tanpa `Last-Modified`/`ETag` juga tidak ada cache heuristik); `/api/auth/get-session` → `no-store`; tanpa cookie → 401. Tidak ada yang perlu diubah menurut aturan Rancangan.
  - **Usulan P3** (urutan, user memilih): (1) **P3a Recharts** – aturan Rancangan terpenuhi (Recharts di load pertama `/dashboard`, disebut di "Reduce unused JavaScript", TBT 446 > 0); sesudahnya ukur ulang keempat halaman app, karena kalau Recharts jadi chunk async, prefetch di halaman lain mungkin ikut hilang. (2) **P3b-1 LCP ringkasan yang di-stream** – buktikan dulu dugaan Temuan 1 (trace performa), baru pilih perbaikan. (3) **P3b-2 form transaksi di setiap halaman** – buktikan dulu lewat `next analyze` siapa yang mengimpor zod/react-hook-form ke load pertama; perbaiki hanya jika angka sesudahnya membaik. Tidak diusulkan: CSS render-blocking dan legacy JS (halaman publik sudah 98–99; perubahan konfigurasi build tanpa bukti manfaat), `bf-cache` (header dari Next untuk halaman ◐).
  - Tanpa perubahan kode. Tabel 6 halaman (lihat Ukur), audit yang gagal per halaman, ringkasan `next analyze` (JS klien per route, 10 modul terbesar `/dashboard`, porsi `recharts`), header caching, elemen LCP. Mesin sama, tanpa proses berat lain. Dari tabel ini ditentukan sub-langkah P3 (ditulis di plan sebelum mulai P3, user memilih jika ada beberapa jalan).
- [ ] P3a. Recharts (hanya jika aturan di Rancangan terpenuhi). Commit `perf(dashboard): load the charts on demand`
  - Test dulu (`monthly-trend.test.tsx`, `category-breakdown.test.tsx`): sebelum chunk tiba placeholder tampil dengan kelas tinggi yang sama dengan grafik, figcaption ringkasan sudah ada, "Lihat tabel" membuka tabel; sesudah tiba grafik tampil (`findBy`). Test lama yang mengandalkan grafik sinkron disesuaikan dengan `findBy`. Mutation check: `loading` tanpa kelas tinggi → test merah.
  - Angka `/dashboard` sebelum/sesudah (kedua varian), `next analyze` snapshot sesudah; browser 390/1024/1440 terang/gelap (grafik, tabel, axe).
- [ ] P3b. Perbaikan lain dari P2 (diisi sesudah P2, satu commit per penyebab, scope sesuai fitur).
- [ ] P4. Gerbang CI. Commit `ci: run lighthouse on public pages`
  - `ci.yml`: sesudah Build, langkah `Lighthouse` (`npm run lighthouse`, env dummy yang sama dengan Build), lalu `actions/upload-artifact@v4` `if: always()` (`name: lighthouse-reports`, `path: .lighthouseci`, `if-no-files-found: ignore`); `timeout-minutes: 20`.
  - Verifikasi lokal: build dengan env dummy CI lalu `npm run lighthouse` → exit 0. Verifikasi CI baru bisa sesudah push (P6): job `ci` hijau, artifact ada, durasi dicatat.
- [ ] P5. Dokumen + cek akhir. Commit `docs: document performance checks`
  - README (Inggris): bagian Performance (tabel skor akhir 6 halaman, cara ukur, kenapa tanpa `revalidate`/`use cache` untuk data user, next/font, tanpa raster image), roadmap v0.3 ("Performance audit" dicentang, a11y tetap untuk task 21 Nov). AGENTS.md: perintah `npm run lighthouse` / `lighthouse:app` (butuh build, `CHROME_PATH`, mereset demo di Neon dev, port 3100), `scripts/` di Structure, gerbang di bullet CI. CONTRIBUTING bagian CI.
  - Cek akhir: lint, typecheck, prettier, full jest 2× (browser ditutup), build env dummy CI, `npm run lighthouse` + `lighthouse:app` hasil akhir (tabel final), `next analyze` snapshot `final`, self-review `git diff develop...HEAD`.
- [ ] P6. Push setelah konfirmasi user; user membuka PR `perf: reach lighthouse mobile 90 and gate pull requests` ke develop dan squash-merge. Sesudah merge: cek job `ci` (termasuk langkah Lighthouse dan artifact) di PR.

## File penting
- Baru: `lighthouserc.cjs`, `scripts/lighthouse.ts`, `scripts/lighthouse-checks.ts` (+ test).
- Diubah: `package.json`, `package-lock.json`, `.gitignore`, `.github/workflows/ci.yml`, README, AGENTS.md, CONTRIBUTING; mungkin `features/dashboard/components/monthly-trend.tsx` + `category-breakdown.tsx` (P3a).
- Acuan: `.claude/skills/frontend-lighthouse/SKILL.md`, `node_modules/next/dist/docs/01-app/02-guides/package-bundling.md`, `lazy-loading.md`, `production-checklist.md`; `lib/auth-demo-plugin.ts` (route demo), `proxy.ts` (redirect tanpa sesi), `components/chart-card.tsx` (`CHART_CONTENT_HEIGHT`).

## Verifikasi
- `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` (full, lewat `node`, exit 0, tanpa `console.error`).
- `npm run build` lalu `npm run lighthouse` dan `npm run lighthouse:app`: keenam halaman Performance ≥ 90 dan semua assertion lolos, URL akhir = URL yang diminta.
- CI: job `ci` hijau dengan langkah Lighthouse, artifact `lighthouse-reports` terunggah.

## Catatan perbaikan
- **P1-1 (cek cookie yang tidak membuktikan apa-apa).** Rancangan awal memeriksa cookie demo dengan `GET /dashboard` → 200. Mutation check (cookie `bogus`) menunjukkan cek itu lolos: `proxy.ts` hanya memeriksa cookie *ada*, dan halaman ◐ menjawab 200 dengan shell statis sebelum stream mengalihkan ke `/login`. Untung `wrongFinalUrls` menangkapnya sesudah Lighthouse jalan. Diperbaiki: cek memakai `GET /api/auth/get-session` (harus ada `user`); mutasi yang sama sekarang berhenti sebelum Lighthouse. Pelajaran: status HTTP halaman PPR bukan bukti sesi.
- **P1-2 (klaim Chrome salah).** Di plan saya tulis "Chrome tidak terpasang" setelah hanya mengecek `C:\Program Files\Google\...`. `agent-browser doctor` menunjukkan Chrome 158 di `C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`, dan healthcheck LHCI menemukannya sendiri. Plan dikoreksi di tempat (Context, langkah P1).
- **P1-3 (komentar salah di script).** Komentar `BETTER_AUTH_URL` menyebut Better Auth menolak sign-in dari Origin lain; percobaan Review Focus 4 membuktikan request tanpa cookie diterima. Komentar diganti dengan keadaan yang benar (403 hanya untuk browser yang sudah punya cookie, gotcha T9-3).
- **P2-1 (angka salah di draf hasil P2).** Saat mencocokkan ulang catatan dengan output script, tiga angka di draf ternyata salah: "7 dari 9 run" (yang benar 6), "LCP teramati 659–887 ms, sesudah event `load`" (yang benar 431–887 ms, dan di `/dashboard` sebelum `load`), dan estimasi CSS render-blocking "40–160 ms" (yang benar 40–150; 154–162 ms adalah durasi request, bukan estimasi penghematan). Ketiganya diperbaiki sebelum commit. Pelajaran: angka ditulis dari output, bukan dari ingatan saat membaca output.
