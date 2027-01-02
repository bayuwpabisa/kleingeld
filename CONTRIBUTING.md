# Contributing

Aturan branch, commit, dan PR untuk Kleingeld.

## Branch

```
main      ●─────────────────●──────────  rilis (production di Vercel), tag v0.x
           \               /
develop     ●───●───●───●─●────────────  integrasi
                 \     /
feature/*         ●───●                  fitur baru, dari develop
```

| Branch | Dibuat dari | Merge ke | Isi |
|---|---|---|---|
| `main` | — | — | Kode rilis. Hanya menerima PR dari `develop` atau `hotfix/*`. |
| `develop` | `main` | `main` | Integrasi semua fitur. Default branch di GitHub. |
| `feature/<nama>` | `develop` | `develop` | Fitur atau dokumen baru |
| `fix/<nama>` | `develop` | `develop` | Bug yang ada di `develop` |
| `hotfix/<nama>` | `main` | `main` dan `develop` | Bug di production |

Nama branch pakai kebab-case, misalnya `feature/transaction-form`, `fix/budget-rounding`.

`main` dan `develop` dilindungi: tidak bisa push langsung, tidak bisa force push, dan tidak bisa dihapus. Semua perubahan lewat PR.

## Commit

Format [Conventional Commits](https://www.conventionalcommits.org/):

```
type(scope): deskripsi singkat
```

- **type:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`
- **scope** (opsional): `transactions`, `budgets`, `bills`, `categories`, `dashboard`, `auth`, `ui`, `db`, `deps` (upgrade dependency, misalnya `fix(deps): upgrade next to 16.4.6`)
- **deskripsi:** huruf kecil, kalimat perintah, tanpa titik di akhir

Contoh:

```
feat(transactions): add transaction form with zod validation
fix(budgets): round progress to whole percent
docs: add git flow guide
```

Perubahan yang merusak kompatibilitas ditandai dengan `!` (`feat(db)!: rename amount column`) atau footer `BREAKING CHANGE: ...`.

Satu commit untuk satu tugas.

## Alur PR

1. `git switch develop && git pull`
2. `git switch -c feature/<nama>`
3. Commit kecil-kecil, lalu `git push -u origin feature/<nama>`
4. Buka PR ke `develop`. Isi template, dan pastikan judul PR mengikuti format commit di atas.
5. Cek checklist di template, lalu **Squash and merge**. Judul PR menjadi pesan commit di `develop`.
6. Branch feature terhapus otomatis setelah merge.

## Rilis

1. Di `develop`, naikkan versi lewat PR biasa: `npm version <versi> --no-git-tag-version` (mengubah `package.json` dan `package-lock.json`, tanpa commit dan tag).
2. Buka PR `develop` → `main`, lalu pilih **Create a merge commit** (jangan squash, supaya `main` dan `develop` tidak bercabang).
   > **Perhatikan tombol merge.** Tombol hijau GitHub bisa sudah berisi **Squash and merge**, cara yang dipakai untuk PR feature. Buka panah di sebelahnya dan pastikan **Create a merge commit** yang terpilih sebelum klik. Di v0.1, PR #7 ter-squash, sehingga perlu PR #8 untuk menarik commit squash itu dari `main` ke `develop`.
3. Beri tag annotated di merge commit `main`, dengan versi yang sama seperti `package.json`. Contoh dari v0.1, ganti versi dan judulnya:
   ```
   git switch main && git pull
   git tag -a v0.1.0 -m "v0.1.0: foundation"
   git push origin v0.1.0
   ```
4. Buat GitHub Release dari tag tersebut.

`develop` tidak perlu menarik merge commit dari `main`; rilis berikutnya tetap merge bersih.

## Hook commit

Hook dipasang otomatis oleh Husky saat `npm install`.

| Hook | Yang dicek |
|---|---|
| `pre-commit` | lint-staged menjalankan `eslint --fix --max-warnings=0` lalu `prettier --write` pada file `.js/.mjs/.cjs/.jsx/.ts/.tsx` yang di-stage, dan `prettier --write` pada `.json/.css`. Commit gagal kalau masih ada error atau warning ESLint. |
| `commit-msg` | commitlint menolak pesan yang tidak sesuai format di atas. Scope di luar daftar hanya memberi peringatan. |

```
git commit -m "update stuff"           # ditolak: tidak ada type
git commit -m "Feat: Add form."        # ditolak: type dan deskripsi harus huruf kecil, tanpa titik
git commit -m "feat(ui): add button"   # lolos
```

Jangan melewati hook dengan `--no-verify`. Kalau hook gagal, perbaiki penyebabnya.

Perintah manual:

- `npm run lint` — ESLint seluruh proyek
- `npm run typecheck` — `next typegen && tsc --noEmit && tsc --noEmit -p cypress`; `next typegen` membuat tipe route dulu supaya route ikut dicek (tidak ada di hook karena lambat; dicek CI)
- `npm run format` / `npm run format:check` — Prettier seluruh proyek. Markdown dan `docs/` sengaja tidak diformat.

## Struktur folder

Kode fitur ada di `features/<nama>/`. Isi standar, aturan impor, dan pola akses data aman ada di [features/README.md](features/README.md).

## CI dan preview

Setiap PR ke `develop` atau `main`, dan setiap push ke kedua branch itu, menjalankan workflow [CI](.github/workflows/ci.yml) di GitHub Actions. Job `ci` menjalankan langkah berikut berurutan, dengan Node versi [.nvmrc](.nvmrc):

1. `npm ci`
2. `npm run lint -- --max-warnings=0`
3. `npm run typecheck`
4. `npm run test:coverage -- --ci`: semua test dengan coverage; gagal juga bila coverage turun di bawah batas di [jest.config.mjs](jest.config.mjs) (satu batas global, dan satu batas per file untuk logika inti). Pakai perintah ini hanya untuk seluruh test; untuk sebagian test, pakai `npm test -- <file>`
5. `npm run format:check`
6. `npm run build`
7. `npm run lighthouse`: Lighthouse mobile untuk `/` dan `/login` pada build itu, median 3 run, dibandingkan dengan budget di [lighthouserc.cjs](lighthouserc.cjs) (Performance ≥ 90, LCP, TBT, CLS, dan skor kategori lain)
8. Laporan Lighthouse (`.lighthouseci/`) diunggah sebagai artifact `lighthouse-reports` (disimpan 14 hari), juga saat budget gagal, supaya alasannya bisa dilihat

Job `e2e` berjalan di sampingnya, dengan Postgres kosong sendiri: `npm ci`, `npm run db:migrate`, `npm run build`, lalu `npm run e2e` (test Cypress di Chrome pada build production).

Kalau satu langkah gagal, buka tab **Checks** di PR untuk melihat langkah mana yang gagal beserta log-nya. Kalau langkah Lighthouse yang gagal, unduh artifact `lighthouse-reports` dari halaman run itu dan buka laporan HTML-nya. Kalau test di job `e2e` yang gagal, screenshot-nya ada di artifact `cypress-screenshots` (disimpan 14 hari). Untuk menjalankan pengecekan job `ci` di lokal sebelum push:

```
npm run lint && npm run typecheck && npm run test:coverage && npm run format:check && npm run build && npm run lighthouse
```

`npm run lighthouse` menyalakan `next start` sendiri di port 3100, jadi port itu harus kosong. Halaman yang perlu login (`/dashboard`, `/transactions`, `/budgets`, `/bills`) tidak diukur di CI karena job `ci` tidak punya database. Ukur di lokal dengan `npm run lighthouse:app` sesudah build. Perintah itu masuk sebagai akun demo, jadi **data demo di database ikut direset**. Hasil dan batas yang diketahui ada di bagian Performance [README](README.md#performance).

Test e2e dijalankan terpisah, sesudah build:

```
npm run e2e
npm run e2e -- --spec cypress/e2e/demo.cy.ts   # satu file saja
```

Perintah itu menyalakan `next start` sendiri di port 3200, jadi port itu harus kosong. Yang dibutuhkan: Chrome, dan `.env.local` dengan database dan auth (lihat [README](README.md#getting-started)). Test masuk sebagai akun demo, jadi **data demo di database ikut direset**. Apa saja yang diuji ada di bagian End-to-end tests [README](README.md#end-to-end-tests).

Vercel terhubung lewat integrasi GitHub. Setiap push ke branch selain `main` mendapat preview deploy, dan bot Vercel menulis link preview di PR. `main` adalah production.

PR di-merge setelah check `ci` dan `e2e` hijau. Sebagian aturan ini dipaksa GitHub lewat ruleset `protect-main-develop` di `develop` dan `main`: `ci` adalah status check wajib, semua percakapan review harus selesai, dan hanya squash atau merge commit yang diizinkan. `e2e` belum dipaksa ruleset, jadi periksa sendiri bahwa check itu hijau sebelum merge.
