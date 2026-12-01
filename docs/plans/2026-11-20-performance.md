# Plan 20 Nov 2026: Optimasi performa (Lighthouse, dynamic import grafik, next/image + next/font, caching, bundle analyzer)

Dikerjakan mulai 1 Des (jadwal bergeser; task dikerjakan berurutan).

**Status 1 Des:** P0 selesai di branch `feature/performance` (dari develop `03e41fb`, belum dipush); berikutnya P1.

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
- Chrome tidak terpasang; yang ada Edge (`C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe`) dan Chrome bawaan agent-browser. Lighthouse memakai `CHROME_PATH`.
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
1. **Cookie gagal → Lighthouse mengukur `/login`.** Tanpa sesi, `proxy.ts` mengalihkan `/dashboard` ke `/login?next=`, dan skornya hijau palsu. Harapan: script berhenti dengan exit ≠ 0 dan menyebut URL yang dialihkan. Dijaga di P1 oleh `wrongFinalUrls` (test) dan cek `GET /dashboard` → 200 sebelum Lighthouse jalan.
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
- `scripts/lighthouse.ts` (`tsx`): (1) tolak kalau `http://localhost:3100` sudah menjawab; (2) spawn `node node_modules/next/dist/bin/next start -p 3100` dengan `BETTER_AUTH_URL=http://localhost:3100`; tunggu `/` menjawab 200 (batas 120 detik); (3) dengan `--app`: `POST /api/auth/sign-in/demo` dengan header `Origin: http://localhost:3100`, cookie dari `sessionCookieFrom`, lalu `GET /dashboard` dengan cookie itu harus 200 (`redirect: "manual"`); (4) jalankan CLI LHCI lewat `node` (path diambil dari field `bin` di `node_modules/@lhci/cli/package.json`, dibaca saat P1, bukan ditebak) dengan `autorun --config=./lighthouserc.cjs` dengan `LHCI_PAGES` dan `LHCI_COOKIE`; (5) baca `.lighthouseci/*.json` (field `requestedUrl` dan `finalDisplayedUrl` dari LHR), gagal kalau `wrongFinalUrls` tidak kosong; (6) matikan server di `finally` (Windows: `taskkill /PID <pid> /T /F`, lainnya `kill`). Exit code = gabungan LHCI dan cek URL.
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
- [ ] P1. Tooling Lighthouse. Commit `chore(deps): add lighthouse ci`
  - `npm i -D @lhci/cli`; cek `package-lock.json` hanya `registry.npmjs.org`; `npm audit` sebelum/sesudah dicatat.
  - Test dulu (merah, modul belum ada) `scripts/lighthouse-checks.test.ts` (`@jest-environment node`; `jest.config.mjs` tidak mengatur `testMatch`, jadi pola bawaan Jest sudah mencakup `scripts/`):
    - `sessionCookieFrom` → `"better-auth.session_token=abc.def"` dari `["better-auth.session_data=x; Path=/", "better-auth.session_token=abc.def; Path=/; HttpOnly; SameSite=Lax"]`; prefix `__Secure-` ikut; tanpa cookie sesi → `null`; array kosong → `null`.
    - `wrongFinalUrls` → `[]` untuk `/dashboard` → `/dashboard`; `["http://localhost:3100/dashboard"]` untuk `/dashboard` → `/login?next=%2Fdashboard`; query di URL akhir yang sama path-nya tidak dianggap salah.
  - Implementasi `lighthouse-checks.ts`, `lighthouse.ts`, `lighthouserc.cjs`, script npm, `.gitignore`. Mutation check: `wrongFinalUrls` selalu `[]` → test redirect merah.
  - Verifikasi: `npm run build` (env `.env.local`), `CHROME_PATH=<Chrome agent-browser>` `npm run lighthouse` → 2 URL × 3 run, exit sesuai assertion; `npm run lighthouse:app` → 4 URL, `finalDisplayedUrl` = URL yang diminta. Review Focus 1: jalankan `--app` dengan cookie sengaja dirusak (variabel debug sementara di scratchpad, bukan di kode) → exit ≠ 0 dengan URL `/login`. Review Focus 2: nyalakan `next start -p 3100` dulu → script menolak. Review Focus 5: `npm run format:check` exit 0 sesudah run; port 3100 kosong sesudah script selesai (`netstat`). Lint, typecheck, full jest.
- [ ] P2. Baseline. Commit `docs: record the performance baseline`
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
(belum ada)
