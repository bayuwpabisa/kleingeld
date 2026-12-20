# Plan 8 Des 2026: Kelola kategori (tambah, ubah, hapus kategori sendiri di Pengaturan)

Status 9 Des: selesai (K0–K7); PR #29 → develop `a2b8bc8`.

## Context
Task tambahan (keputusan user 4 Des, dicatat di `docs/mvp-scope.md`): kategori kustom adalah must-have di scope ("Kategori bawaan … plus tambah/ubah/hapus kategori sendiri"), tetapi belum punya task di jadwal Notion. Dikerjakan sesudah audit 21 Nov (PR #28 → develop `cdfe1bc`) dan **sebelum rilis v0.3**. Tujuannya: pengguna bisa merapikan kategorinya sendiri tanpa jalan buntu dan tanpa merusak data transaksi, budget, atau tagihan.

Keadaan sekarang:
- Pengaturan (`app/(app)/settings/page.tsx`): kartu kiri masih `PagePlaceholder` "Daftar kategori akan tampil di sini."; kartu kanan Profil, Tampilan, Akun.
- API: hanya `GET /api/categories` (`features/categories/server/categories-repo.ts` `listCategories`, urut pengeluaran dulu lalu nama dengan `Intl.Collator("id-ID")`) dan `useCategories` (`categoryKeys.all`, staleTime 5 menit), dipakai pemilih kategori di form transaksi, budget, tagihan, dan filter.
- `CategoryDto` (`schemas/category.ts`) = `{ id, name, type, icon }`.
- Tabel `categories` (`db/schema.ts`): `isDefault` sudah ada, `icon` = nama ikon Lucide, unik per `(userId, type, name)` (peka huruf besar/kecil). Transaksi dan tagihan → kategori **RESTRICT**; budget → kategori **CASCADE**. User baru dapat salinan `DEFAULT_CATEGORIES` (`db/default-categories.ts`); demo punya tambahan "Kopi & jajan" (`db/demo/demo-user.ts`) dan seluruh kategorinya dibuat ulang tiap reset demo.
- `components/ui/category-icon.tsx`: 10 ikon, fallback `Tag`; komentarnya sudah menyebut daftar akan tumbuh ke ±20 saat kategori bisa diubah. DESIGN.md: "user memilih dari daftar kurasi ±20 ikon Lucide", kategori tanpa warna sendiri.
- Wireframe 09 Pengaturan (desktop + HP): kartu "Kategori", tab Pengeluaran/Pemasukan, "+ Tambah kategori" (HP "+ Tambah"), baris ikon + nama + "Pengeluaran · bawaan"/"buatan sendiri" + menu "…".

## Pendekatan
Pertanyaan utamanya: apa yang terjadi saat kategori yang masih dipakai dihapus.

| | Cara | Untung | Rugi |
|---|---|---|---|
| A | Tolak hapus, tampilkan jumlah pemakaian | Paling sederhana, sesuai RESTRICT yang ada | Jalan buntu: puluhan transaksi harus diubah satu per satu dulu |
| **B (dipilih)** | **Hapus + pindahkan**: bila dipakai, wajib pilih kategori pengganti bertipe sama; transaksi dan tagihan dipindah dalam satu transaksi database | Tugas selesai dalam satu langkah, riwayat utuh, tanpa migrasi | Dialog lebih kaya (pemakaian + pemilih), logika server pemindahan |
| C | Arsipkan (sembunyikan dari pilihan, riwayat tetap) | Riwayat tidak berubah | Kolom + migrasi produksi; semua query, filter, grafik harus membedakan aktif/arsip; paling rawan |

User menyerahkan rancangan ke saya ("usulkan rancangan lengkap saja") dan menyetujui B beserta rancangan di bawah (8 Des).

## Tujuan dan batasan
- Tujuan: tambah kategori (nama, tipe, ikon), ubah nama dan ikon, hapus dengan pemindahan, semuanya di Pengaturan, aksesibel (WCAG 2.2 AA, keyboard), di 320–1440px terang/gelap.
- Bukan tujuan: urutan kategori manual, warna kategori, batas jumlah kategori, arsip, gabung kategori tanpa menghapus, ikon bebas di luar daftar kurasi.
- Gagal walau "jalan": transaksi/tagihan hilang atau jadi yatim; budget atau tagihan menunjuk kategori pemasukan; pengguna tidak bisa lagi mencatat pemasukan/pengeluaran karena kategorinya habis; nama kategori lama masih tampil di daftar/dashboard sesudah diubah.
- Tanpa migrasi database (produksi tetap butuh 0002 + 0003 sebelum v0.3, tidak bertambah).

## Rancangan

### Aturan data (repo, dijaga test PGlite)
- Kategori **bawaan dan buatan sendiri** sama-sama boleh diubah dan dihapus (salinan per user). `isDefault` hanya untuk label.
- **Tipe dikunci** sesudah dibuat; yang bisa diubah hanya **nama** dan **ikon**.
- **Nama**: di-trim, 1–30 karakter (`MAX_CATEGORY_NAME_LENGTH`), unik per user + tipe **tanpa membedakan huruf besar/kecil** (dicek di repo dengan `lower(name)`; constraint unique yang ada tetap jadi penjaga terakhir). Dobel → 409 `conflict("name", "Nama ini sudah dipakai kategori pengeluaran lain")` / "…pemasukan lain". Ubah nama ke nama sendiri dengan huruf berbeda ("makan" → "Makan") boleh.
- **Ikon**: harus salah satu dari daftar kurasi (lihat Ikon). Ikon lama di database yang tidak ada di daftar tetap ditampilkan (fallback `Tag`) dan tidak memblokir PATCH yang hanya mengubah nama.
- **Hapus**:
  - Tidak dipakai (0 transaksi, 0 tagihan) → dihapus; budget-nya ikut (CASCADE).
  - Dipakai tanpa `moveTo` → 409 `in_use`.
  - Dengan `moveTo`: target harus milik user, bertipe sama, dan bukan kategori itu sendiri (selain itu 400 di field `moveTo`; target tidak ada/milik user lain → 400 juga, bukan 404, supaya 404 tetap berarti kategori yang dihapus). Dalam **satu transaksi database**: `transactions.categoryId` dan `bills.categoryId` dipindah ke target, lalu kategori dihapus (budget-nya ikut). Budget target tidak berubah.
  - Kategori **terakhir dari tipenya** → 409 `last_of_type` (berlaku juga bila tidak dipakai).
  - Tanpa Urungkan (pemindahan tidak bisa dikembalikan dengan rapi); dialog konfirmasi menyebut semua akibat.
- Semua query di-scope ke user; kategori user lain terlihat sama dengan yang tidak ada (404).

### API (pola route budget/tagihan: `getCurrentUser` → 401, `readJson` + Zod → 400, bentuk error `lib/api/http.ts`)
- `GET /api/categories` → `CategoryDto[]`, kini dengan `isDefault: boolean` (tambahan; pemakai lama tidak berubah).
- `POST /api/categories` `{ name, type, icon }` → 201 `CategoryDto`.
- `PATCH /api/categories/[id]` `{ name?, icon? }` (minimal satu) → 200 `CategoryDto`.
- `GET /api/categories/[id]/usage` → `{ transactions: number, bills: number, budget: number | null, lastOfType: boolean }` (`budget` = nominal batas atau null).
- `DELETE /api/categories/[id]?moveTo=<uuid>` → 200 `{ moved: { transactions, bills }, to: CategoryDto | null }`; 409 `in_use` / `last_of_type`; 400 `moveTo`; 404.
- Zod `schemas/category.ts`: `categoryInputSchema`, `categoryUpdateSchema`, `categoryDeleteQuerySchema`, tipe `CategoryUsage`, `CategoryDeleteResult`. Tanpa impor database atau Lucide.

### Ikon
- `schemas/category-icons.ts` (tanpa impor Lucide, dipakai skema dan UI; di `schemas/`, bukan `features/`, karena `components/ui` dan `schemas/` tidak boleh mengimpor dari `features/`, Catatan K-1): `CATEGORY_ICONS` = daftar `{ name, label }` berurutan, 20 ikon: 10 yang ada (utensils Makan, bus Transport, receipt Tagihan, clapperboard Hiburan, shopping-bag Belanja, heart-pulse Kesehatan, wallet Dompet, laptop Laptop, coins Koin, coffee Kopi) + house Rumah, car Mobil, fuel Bensin, gift Hadiah, graduation-cap Pendidikan, plane Liburan, paw-print Hewan peliharaan, dumbbell Olahraga, smartphone Ponsel, piggy-bank Tabungan. Label final boleh disesuaikan saat K1 (panggilan saya).
- `CategoryIcon` memetakan ke-20 nama ke komponen Lucide (hanya yang terdaftar yang di-bundle). Test memastikan setiap nama di `CATEGORY_ICONS` punya komponen.

### Client
- `features/categories/api/`: `categoryKeys.all` tetap; `use-create-category.ts`, `use-update-category.ts`, `use-delete-category.ts`, `use-category-usage.ts` (key `["categories", "usage", id]`, hanya saat dialog hapus terbuka, staleTime 0).
- Mutation **tidak optimistic** (pola budget): busy sampai server menjawab. Sesudah berhasil: invalidasi `categoryKeys.all` **dan** `refetchAfterChange` (`features/transactions/api/optimistic.ts`: transaksi, budget, tagihan), karena nama dan ikon kategori ikut tampil di daftar transaksi, grafik, budget, dan tagihan. Gagal create/update tampil di form (tanpa toast); gagal hapus tampil di dialog.
- Prefetch: `features/categories/server/prefetch-categories.ts` (pola `prefetchBudgets` + `prefetchQueryClient`), section Server Component di `<Suspense>` + `HydrationBoundary`, jadi tidak ada `/api/` pada muat pertama Pengaturan.

### UI (Pengaturan, kartu kiri; ikut wireframe 09 kecuali yang ditandai)
```
Kategori                        [+ Tambah kategori]
(Pengeluaran) ( Pemasukan )
(ikon) Makan                          [Ubah] [Hapus]
       Bawaan
(ikon) Kopi & jajan                   [Ubah] [Hapus]
       Buatan sendiri
```
- Komponen `features/categories/components/`: `CategorySettings` (kartu, tab, daftar), `CategoryEditorProvider` (context + `useState`: form terbuka/mode, hapus terbuka, `deleted`; direset `useResetOnHide`), `CategoryForm` (dialog), `DeleteCategoryDialog`, `CategorySettingsSkeleton`.
- Tab = `SegmentedControl` (radio native) Pengeluaran/Pemasukan, state lokal (boleh bertahan saat halaman tersembunyi, seperti filter).
- Baris: ikon dalam lingkaran 40px `bg-surface-muted` (pola baris transaksi), nama (dipotong "…"), di bawahnya "Bawaan" / "Buatan sendiri" `text-sm text-fg-muted` (tipe tidak diulang karena tab sudah menyebutnya; menyimpang dari wireframe). **Menu "…" diganti dua tombol ikon** (pensil, tempat sampah; `aria-label` "Ubah kategori Makan" / "Hapus kategori Makan"): menu dropdown aksesibel adalah komponen baru yang rumit, dua tombol langsung terjangkau Tab. Target 44px di HP, 40px desktop.
- Tombol tambah: "Tambah kategori" di header kartu, semua lebar (HP wireframe "+ Tambah"; label dipendekkan hanya bila diukur tidak muat di 320px).
- **Form tambah/ubah** (Dialog, bottom sheet di HP; RHF + Zod): judul "Tambah kategori" / "Ubah kategori"; **Nama**; **Tipe** (`SegmentedControl`, hanya saat tambah, awalnya tab yang aktif; saat ubah tampil sebagai teks tetap "Pengeluaran" + hint "Tipe tidak bisa diubah."); **Ikon** = `fieldset` + legend "Ikon", grid radio native berisi ikon (nama aksesibel = label), di bawahnya teks "Dipilih: Rumah"; awalnya ikon pertama untuk kategori baru. Aksi **Batal** · **Simpan kategori**. Berhasil → dialog tutup + toast "Kategori ditambahkan" / "Kategori disimpan"; tab pindah ke tipe kategori baru bila berbeda.
- **Dialog hapus** "Hapus kategori ini?": ikon + nama, lalu memuat pemakaian (skeleton setinggi isi; gagal → pesan + "Coba lagi"):
  - tidak dipakai: "Kategori ini belum dipakai transaksi atau tagihan." → **Hapus**;
  - dipakai: "Dipakai 40 transaksi dan 1 tagihan." + `Select` **Pindahkan ke** (kategori bertipe sama kecuali dirinya, tanpa pilihan awal, wajib) + "Transaksi dan tagihannya dipindah ke kategori itu. Tindakan ini tidak bisa diurungkan." → **Pindahkan dan hapus**;
  - punya budget: tambah baris "Budget Rp1.500.000 untuk kategori ini ikut dihapus.";
  - terakhir dari tipenya: "Ini satu-satunya kategori pengeluaran. Tambah kategori pengeluaran lain dulu sebelum menghapusnya." → hanya **Tutup** (tombol Hapus di baris tetap aktif; tombol nonaktif tidak menjelaskan alasannya).
  - Berhasil → dialog tutup + toast "Kategori dihapus" / "Kategori dihapus. 40 transaksi dan 1 tagihan dipindah ke Makan." Fokus ke baris berikutnya di tab itu (`useFocusAfterDelete`), cadangan: tombol Tambah kategori.
- States kartu: skeleton (tinggi sama dengan daftar default), gagal "Kategori gagal dimuat. Periksa koneksi lalu coba lagi." + **Coba lagi**, offline seperti halaman lain. Daftar satu tipe tidak pernah kosong (aturan `last_of_type`).
- Teks deskripsi header Pengaturan tetap "Kategori, tampilan, dan akun.".

### Interaksi dengan fitur lain (hasil pemeriksaan pembangun, 8 Des)
- **Urungkan yang masih menunggu.** Toast "Urungkan" (hapus transaksi, budget, tagihan, pembayaran tagihan) mengirim `categoryId` lama. Bila kategorinya lalu dihapus, Urungkan itu akan ditolak server. Di aplikasi ini tidak terjadi lewat jalur biasa: hanya ada satu toast, dan toast "Kategori dihapus" **menggantikannya**, sehingga callback Urungkan ikut dibuang (`lib/store/toast-slice.ts`: "dropped whenever the toast is replaced or closed"). Dijaga satu test di K5 (toast Urungkan dari hapus transaksi → hapus kategori → tombol Urungkan hilang). Hapus kategori dari tab/perangkat lain sementara toast terbuka → server menolak dengan pesan gagal yang sudah ada (tidak ada data yang dihapus dua kali). Panggilan saya.
- **Filter Transaksi berisi kategori terhapus** (`?category=<id lama>`): perilaku yang sudah ada dipertahankan: chip "Kategori tidak ditemukan" yang bisa dihapus (`transaction-toolbar.tsx`), daftar kosong. Dicek di browser K5, tanpa kode baru. Draf form transaksi di HP yang masih memegang kategori terhapus: pemilih tampil tanpa pilihan, simpan ditolak "Pilih kategori"/`category_not_found` seperti sekarang. Panggilan saya.
- Balapan dua hapus yang menghabiskan satu tipe, atau transaksi baru di kategori yang sedang dihapus: cek `last_of_type` dan pemindahan dijalankan di dalam transaksi database yang sama dengan penghapusan; detail penguncian diserahkan ke pembangun.

### State dan transisi
| Komponen | Pemilik state | Transisi | Test |
|---|---|---|---|
| Daftar kategori | TanStack `categoryKeys.all` + `useState` tab | hydrated → tampil tanpa fetch; tanpa hydrate → skeleton → data / gagal / offline; gagal → Coba lagi → data; ganti tab → daftar tipe itu; mutation selesai → refetch | satu test per transisi + axe |
| CategoryForm | RHF + editor context | tutup → tambah (tipe = tab) / ubah (nilai lama, tipe tetap); simpan → busy → tutup + toast / gagal → pesan di form; dobel → 409 di field Nama; Batal/Esc → tutup, fokus kembali ke pemicu | satu test per transisi + axe |
| DeleteCategoryDialog | editor context + TanStack usage + RHF/`useState` pengganti | buka → memuat → tidak dipakai / dipakai / punya budget / terakhir dari tipe / gagal muat → Coba lagi; Pindahkan tanpa pilihan → error field; hapus → busy → tutup + toast + fokus ke baris berikutnya / gagal (409, jaringan) → pesan di dialog | satu test per transisi + axe |
| Halaman tersembunyi (Activity) | editor context | form dan dialog hapus tidak muncul lagi sesudah kembali | test `<Activity mode="hidden">` → `"visible"` |

## Langkah dan commit
Branch `feature/categories` dari develop `cdfe1bc`. Scope commit: `categories` ditambahkan ke `scope-enum` commitlint di K0 (panggilan saya; sekarang hanya peringatan, tetapi aturan kerja memakai scope dari daftar). Sebelum tiap commit: Prettier pada file baru/berubah, `check.ps1` (typegen + tsc, eslint, prettier, **full** jest lewat `node`, satu log per run, exit code dicatat, 0 `console.error`), `git status`, `git diff --stat`, centang + catatan. Tes dulu dan terlihat merah; tiap test regresi dapat mutation check. UI dicek di browser per langkah (320/390/1024/1440, terang/gelap, axe) sebelum commit; data uji dibersihkan (reset demo). Berhenti setelah tiap langkah dan tunggu "lanjut".

Pelaksanaan: aku sendiri di sesi ini (cara kerja task sebelumnya), stop sesudah tiap langkah.

### Batasan global (berlaku untuk setiap langkah)
- TypeScript strict, tanpa `any`/cast/stub; semua pesan untuk pengguna berbahasa Indonesia; tanpa dependensi baru; tanpa migrasi.
- `schemas/` dan `components/` tidak mengimpor dari `features/`; impor lintas fitur langsung ke file (tanpa barrel).
- Test PGlite: file `@jest-environment node`, `TEST_DB_TIMEOUT` sebagai timeout hook/test yang memanggil `createTestDb`. Test komponen: `renderWithProviders`, mock `apiFetch`, `toHaveNoViolations` (jest-axe), tanpa `console.error`.
- Tailwind v4: jangan campur breakpoint arbitrer dan bernama pada satu properti.
- Commit lewat file pesan di scratchpad (`git commit -F`), scope `categories`/`ui`/`transactions`.

### Fokus review (masukan yang tidak dicakup langsung oleh daftar transisi)
1. Nama berisi spasi saja, spasi di tepi, atau beda huruf ("MAKAN" saat "Makan" ada) → spasi saja ditolak "Isi nama kategori", tepi di-trim saat disimpan, beda huruf 409 di Nama. Test di K1 (skema + repo).
2. `moveTo` ke kategori tipe lain, ke dirinya, ke milik user lain, atau ke id acak → 400 `moveTo`, **tidak ada yang berubah** (transaksi tetap di kategori asal). Test di K1.
3. Kategori tagihan yang pembayarannya tertaut dihapus → tagihan dan transaksi pembayarannya pindah, `billId`/`billPeriod` tetap, jadwal tagihan (bulan dibayar) sama. Test di K1.
4. Ganti nama tampil di semua tempat tanpa muat ulang → hook mutation meng-invalidasi `categoryKeys.all`, `transactionKeys.all`, `budgetKeys.all`, `billKeys.all`. Test di K4.
5. Server menolak karena keadaan berubah sejak dialog dibuka (kategori lain dihapus di tab lain → kini `last_of_type`; transaksi baru → `in_use`) → pesan server tampil di dialog, dialog tetap terbuka, data dimuat ulang. Test di K5.

### K0. Plan + persiapan
- [x] Centang A7 di `docs/plans/2026-11-21-a11y-security-audit.md`: "dipush `079e9ac` (oleh user), PR #28 → develop `cdfe1bc`; `ci` lolos menurut user (tidak bisa kucek: batas API GitHub); header dan console preview Vercel belum dicek."
- [x] `commitlint.config.mjs`: tambah `"categories"` ke `scope-enum`.
- [x] `docs/mvp-scope.md`: catatan 5 Des menunjuk plan ini.
- [x] Prettier + `check.ps1` (salin dari scratchpad sesi lalu bila hilang). Commit `docs: plan category management`.
  - 8 Des: `check.ps1` (disalin ke scratchpad sesi ini) typegen, tsc, eslint, prettier, jest exit 0; **117 suite / 1182 test**, 0 `console.error` (log `check-085232.log`).

### K1. Aturan data
**File:** baru `schemas/category-icons.ts`, `schemas/category.test.ts`; ubah `schemas/category.ts`, `components/ui/category-icon.tsx` (+ test), `features/categories/server/categories-repo.ts` (+ test).

**Menghasilkan:**
- `CATEGORY_ICONS: readonly { name: CategoryIconName; label: string }[]` (20, urutan di Ikon), `CATEGORY_ICON_NAMES` (tuple untuk `z.enum`), `type CategoryIconName`.
- `MAX_CATEGORY_NAME_LENGTH = 30`; `categoryInputSchema` `{ name, type, icon }` (type = `z.enum(TRANSACTION_TYPES)`), `categoryUpdateSchema` `{ name?, icon? }` (minimal satu, pesan "Tidak ada yang diubah"), `categoryDeleteQuerySchema` `{ moveTo?: uuid }` (pesan "Pilih kategori pengganti"); tipe `CategoryInput`, `CategoryUpdate`, `CategoryDto` (+ `isDefault: boolean`), `CategoryUsage`, `CategoryDeleteResult`.
- Repo: `type CategoryWriteResult<R extends string> = { ok: true; data: CategoryDto } | { ok: false; reason: R }`; `listCategories(db, userId)` (+`isDefault`); `createCategory(db, userId, input): Promise<CategoryWriteResult<"duplicate">>`; `updateCategory(db, userId, id, patch): Promise<CategoryWriteResult<"not_found" | "duplicate">>`; `categoryUsage(db, userId, id): Promise<CategoryUsage | null>`; `deleteCategory(db, userId, id, moveTo?: string): Promise<{ ok: true; data: CategoryDeleteResult } | { ok: false; reason: "not_found" | "in_use" | "last_of_type" | "move_target_invalid" }>`.
- `deleteCategory` dalam satu `db.transaction`: kunci kategori user bertipe sama (`.for("update")`) dulu, lalu cek urut: ada → `last_of_type` → hitung pemakaian → `in_use` bila dipakai tanpa `moveTo` → target valid (milik user, tipe sama, bukan dirinya; `moveTo` pada kategori tak terpakai tetap divalidasi) → update `transactions` dan `bills` → hapus. Dobel nama dicek dengan `lower(name)` di transaksi yang sama sebelum insert/update; konflik constraint tetap → `duplicate`.

**Test (merah dulu):**
- `schemas/category.test.ts`: trim; "   " → "Isi nama kategori"; 31 karakter → "Nama maksimal 30 karakter"; ikon di luar daftar → "Pilih ikon"; update `{}` → "Tidak ada yang diubah"; `moveTo` bukan uuid → "Pilih kategori pengganti".
- `category-icon.test.tsx`: setiap `CATEGORY_ICON_NAMES` dirender dengan `data-icon` = namanya (tidak jatuh ke `tag`).
- `categories-repo.test.ts` (PGlite, dua user): `listCategories` membawa `isDefault`; create sukses + trim; create "makan" saat "Makan" ada → `duplicate`, tetapi "Makan" bertipe pemasukan boleh; update nama/ikon; update "Makan" → "makan" (dirinya) boleh; update ke nama kategori lain → `duplicate`; update milik user lain → `not_found`; usage `{ transactions, bills, budget, lastOfType }` benar dan `null` untuk milik user lain; hapus tak terpakai → hilang + budget-nya hilang; hapus terpakai tanpa `moveTo` → `in_use`, tidak ada yang berubah; dengan `moveTo` → transaksi + tagihan pindah, `billId`/`billPeriod` sama, budget target tetap, `moved` benar; `moveTo` tipe lain / dirinya / milik user lain / acak → `move_target_invalid`, tidak ada yang berubah; kategori terakhir tipenya → `last_of_type`; milik user lain → `not_found`, data user itu utuh.
- Mutation check: hapus `.for("update")` tidak bisa dibuktikan merah di PGlite (satu koneksi), jadi dicatat "belum dicek: balapan dua koneksi"; untuk aturan lain, matikan satu cek → test terkait merah → pulihkan.

**Commit:** `feat(categories): add category rules and data access`.
- [x] 8 Des: test ditulis dulu dan terlihat merah (21 dari 23 di tiga file; modul/fungsi belum ada). Sesudah implementasi hijau. Mutation check 6×, masing-masing merah lalu dipulihkan: nama peka huruf besar/kecil (2 test), tanpa `last_of_type` (1), tanpa `in_use` (2), pengganti boleh dirinya (1), ganti huruf nama sendiri dianggap dobel (1), tagihan tidak ikut dipindah (1). `check.ps1`: typegen, tsc, eslint, prettier, jest exit 0; **118 suite / 1235 test**, 0 `console.error` (log `check-102839.log`).

### K2. Endpoint
**File:** ubah `app/api/categories/route.ts` (+POST); baru `app/api/categories/[id]/route.ts` (PATCH, DELETE), `app/api/categories/[id]/usage/route.ts` (GET), `features/categories/server/responses.ts`; test di sebelah masing-masing (mock `@/lib/session` dan repo, pola `app/api/budgets/[id]/route.test.ts`).

**Pemetaan:** id bukan uuid → 404; `duplicate` → `conflict("name", "Nama ini sudah dipakai kategori pengeluaran lain")` / "…pemasukan lain"; `in_use` → `conflict("moveTo", "Kategori ini masih dipakai. Pilih kategori pengganti.")`; `last_of_type` → `apiError(409, "conflict", "Ini satu-satunya kategori pengeluaran. Tambah kategori pengeluaran lain dulu.", { formErrors: [pesan] })` (pemasukan sesuai); `move_target_invalid` → `invalidFields({ moveTo: ["Pilih kategori pengganti dengan tipe yang sama"] })`; query DELETE dibaca dari `new URL(request.url).searchParams` lewat `categoryDeleteQuerySchema` → 400. POST 201, PATCH 200, DELETE 200 `CategoryDeleteResult`, GET usage 200 / 404.

**Test:** 401 tanpa sesi untuk keempat handler; 415/400 body; setiap pemetaan di atas dengan `toStrictEqual` pada body. **Commit:** `feat(categories): add category endpoints`.
- [x] 8 Des: test route ditulis dulu dan merah (2 file belum punya `route.ts`, 6 test POST gagal). Hijau sesudah implementasi: 29 test di tiga file. Mutation check 4×, masing-masing merah lalu dipulihkan: nama tipe tertukar (2 test), `last_of_type` di field, bukan form (2), `moveTo` tidak diteruskan (2), cek uuid di usage dibuang (1). `check.ps1`: typegen, tsc, eslint, prettier, jest exit 0; **120 suite / 1262 test**, 0 `console.error` (log `check-130811.log`). Belum dicek: endpoint lewat HTTP sungguhan; dipakai lewat UI mulai K3.

### K3. Daftar di Pengaturan
**File:** baru `features/categories/api/requests.ts`, `keys.ts` (pindahkan `categoryKeys` dari `use-categories.ts`, tambah `usage(id)` = `["categories", "usage", id]`), `features/categories/server/prefetch-categories.ts`, `features/categories/components/category-settings.tsx` (+ test), `category-settings-section.tsx`; ubah `app/(app)/settings/page.tsx` (ganti `PagePlaceholder`), `features/categories/api/use-categories.ts`.

**Menghasilkan:** `createCategory(input)`, `updateCategory(id, patch)`, `fetchCategoryUsage(id, signal)`, `deleteCategory(id, moveTo?)` (`apiFetch`); `prefetchCategories(db, userId): Promise<DehydratedState>`; `CategorySettings` (client) + `CategorySettingsSkeleton`; `CategorySettingsSection` (server: `requireUser`, prefetch, `HydrationBoundary`, di `<Suspense>`).

**Test:** hydrated → baris tampil tanpa `apiFetch`; tab Pemasukan → hanya kategori pemasukan; "Bawaan"/"Buatan sendiri"; tombol Tambah/Ubah/Hapus **belum dirender** di langkah ini (datang bersama dialognya di K4/K5); skeleton → data; gagal → "Kategori gagal dimuat. Periksa koneksi lalu coba lagi." → Coba lagi → data; offline; axe. **Browser:** 320/390/1024/1440 terang/gelap, axe, 0 `/api/` muat pertama (dev). **Commit:** `feat(categories): list categories in settings`.
- [x] 8 Des: test ditulis dulu dan merah (`prefetch-categories` dan `category-settings` belum ada). Hijau: 34 test di `features/categories`. Mutation check 3×, merah lalu dipulihkan: tanpa saring tipe (3 test), label Bawaan/Buatan sendiri tertukar (2), `aria-busy` selalu false (2). Browser (`next dev`, akun demo, data demo di-reset saat masuk): 7 kategori pengeluaran demo + 3 pemasukan tampil benar, "Kopi & jajan" = Buatan sendiri; muat ulang Pengaturan: 28 request, **0 ke `/api/`**, console hanya `[HMR] connected`; axe 0 violation terang dan gelap; tangkapan layar 320 terang, 390 gelap (tab Pemasukan), 1024 terang, 1440 gelap, tanpa teks terpotong atau tumpang tindih. `check.ps1` run pertama: jest exit 1, 2 test grafik (`monthly-trend`, `category-breakdown`) lewat batas 20 s memuat Recharts tepat sesudah dev server dan browser ditutup; dua file itu sendiri 20/20 lulus, run kedua semua exit 0, **122 suite / 1273 test**, 0 `console.error` (log `check-195320.log`). Tinggi baris skeleton disamakan dengan baris asli dari kelas (24 + 20 px), belum diukur di browser.

### K4. Tambah dan ubah
**File:** baru `features/categories/api/refresh.ts`, `use-create-category.ts`, `use-update-category.ts` (+ test), `features/categories/components/category-editor.tsx`, `category-form.tsx`, `category-icon-picker.tsx` (+ test); ubah `category-settings.tsx`.

**Menghasilkan:** `refreshAfterCategoryChange(queryClient): Promise<unknown>` = invalidasi `categoryKeys.all` + `refetchAfterChange`; `useCreateCategory()`, `useUpdateCategory()` (toast sukses "Kategori ditambahkan"/"Kategori disimpan", gagal ke form); `CategoryEditorProvider`, `useCategoryEditor()` dengan `editor: { mode: "closed" } | { mode: "create"; type: TransactionType } | { mode: "edit"; category: CategoryDto }`, `deleting: CategoryDto | null`, `deleted: string | null` + `openCreate(type)`, `openEdit`, `close`, `openDelete`, `closeDelete`, `markDeleted`, `clearDeleted` (reset `useResetOnHide`); `AddCategoryButton`.

**Test:** setiap baris tabel transisi CategoryForm; hook: `invalidateQueries` dipanggil untuk keempat key (Fokus review 4; mutation check: buang satu key → merah); tipe tetap saat ubah; 409 → pesan di field Nama; ikon dipilih dengan panah (radio native) dan "Dipilih: …" berubah; Activity hidden → visible menutup form; axe dialog. **Browser:** tambah, ubah nama → nama baru di Transaksi dan Dashboard tanpa muat ulang; 409; 320–1440 terang/gelap. **Commit:** `feat(categories): add and edit categories`.
- [x] 8 Des: test ditulis dulu dan merah (modul hook, picker, form belum ada). Hijau: 61 test di `features/categories`. Mutation check 4×, masing-masing merah: ganti nama tanpa `refetchAfterChange` (1 test), PATCH mengirim semua field (2), tab tidak pindah sesudah tambah (1), tanpa `useResetOnHide` (1). Browser (`next dev`, akun demo): tambah "Rumah" → dialog tutup, toast "Kategori ditambahkan", baris muncul, fokus ke tombol Tambah; ganti "Makan" → "Makan & minum" → nama baru di Pengaturan, Dashboard dan Transaksi lewat sidebar tanpa muat ulang (penanda `window` tetap ada), lalu kembali ke "Makan" dan Transaksi ikut; tambah "makan" → 409 di bawah Nama, fokus di Nama, `aria-invalid`; axe 0 violation (daftar, dialog tambah, dialog ubah, terang/gelap); tangkapan layar 320 gelap (daftar + dialog ubah), 390 terang (bottom sheet 409), 390 gelap, 1440 terang (dialog tambah). Simpan pertama di dev > 1,5 s (kompilasi route), berikutnya 413 ms sampai dialog tertutup. Data demo di-reset (keluar, masuk demo lagi; "Rumah" hilang). `check.ps1` run pertama: prettier exit 1 (`category-editor.tsx` belum diformat sesudah edit terakhir), diformat, run kedua semua exit 0, **125 suite / 1300 test**, 0 `console.error` (log `check-204517.log`).

### K5. Hapus dan pindahkan
**File:** baru `features/categories/api/use-category-usage.ts`, `use-delete-category.ts` (+ test), `features/categories/components/delete-category-dialog.tsx` (+ test); ubah `category-settings.tsx` (tombol Hapus, `data-focus-id` pada tombol Ubah, `useFocusAfterDelete` dengan id tab aktif, `paused` selama dialog terbuka).

**Menghasilkan:** `useCategoryUsage(id: string | null)` (`enabled` bila id, `staleTime: 0`); `useDeleteCategory()` (sukses: toast "Kategori dihapus" atau "Kategori dihapus. 40 transaksi dan 1 tagihan dipindah ke Makan." — bagian nol dihilangkan; lalu `refreshAfterCategoryChange`; gagal ke dialog).

**Test:** setiap baris tabel transisi DeleteCategoryDialog; Pindahkan tanpa pilihan → "Pilih kategori pengganti" tanpa request; pilihan pengganti = tipe sama tanpa dirinya; 409 `last_of_type`/`in_use` dari server → pesan di dialog + usage dimuat ulang (Fokus review 5); fokus sesudah hapus ke baris berikutnya, terakhir → sebelumnya; toast Urungkan hapus transaksi lalu hapus kategori → tombol Urungkan hilang; Activity; axe. **Browser:** keempat keadaan dialog di 390/1440 terang/gelap; filter Transaksi `?category=<id terhapus>` → chip "Kategori tidak ditemukan"; reset demo sesudahnya. **Commit:** `feat(categories): delete a category and move its transactions`.
- [x] 8 Des: test ditulis dulu dan merah (15 test dialog gagal, 2 file belum punya modul). Hijau: 87 test di `features/categories`. Mutation check 6× (cadangan di root scratchpad, tiap `cp` dicek), masing-masing merah lalu dipulihkan dan dicek `cmp`: tanpa `markDeleted` (2 test fokus), tanpa cek pengganti (1), refresh tanpa `exact` (4: dialog sempat memuat ulang pemakaian kategori yang sudah terhapus), tanpa muat ulang pemakaian sesudah 409 (2), pengganti boleh dirinya (1), dialog hapus tidak direset saat halaman tersembunyi (1). Browser (`next dev`, akun demo): Hiburan (14 transaksi, budget Rp320.000) → "Pindahkan dan hapus" tanpa pilihan: "Pilih kategori pengganti", fokus di select, `aria-invalid`; pilih Belanja → toast "Kategori dihapus. 14 transaksi dipindah ke Belanja.", fokus ke "Ubah kategori Kesehatan", Belanja kini 35 transaksi dan budget tetap Rp410.000; `/transactions?category=<id Hiburan>` → "Kategori tidak ditemukan" + Hapus filter, daftar kosong; Lainnya (tidak dipakai) → "Kategori dihapus", fokus ke baris sebelumnya (Gaji); Freelance (3 transaksi) → Gaji; Gaji kini terakhir → pesan + "Oke" saja. axe 0 violation di semua keadaan; 1 "incomplete" kontras di dialog, diukur sendiri: 6,10:1 (terang), 7,48:1 dan 14,46:1 (gelap). Tangkapan layar: 1440 terang (dipakai + budget), 390 gelap (tidak dipakai, dipakai, terakhir), 1440 gelap (terakhir), 1440 terang (filter). Data demo di-reset (keluar, masuk demo; 10 kategori kembali). `check.ps1` run pertama: jest exit 1, 1 test grafik (`monthly-trend`) lewat 20 s tepat sesudah dev server dan browser ditutup (sama seperti K3); run kedua semua exit 0, **127 suite / 1326 test**, 0 `console.error` (log `check-210955.log`).

### K6. Dokumen dan cek akhir
- [x] DESIGN.md (Pengaturan › Kategori: baris, tombol, form, ikon final, dialog hapus), AGENTS.md (baris Categories: aturan, endpoint, kunci, refresh), README (fitur, 4 endpoint, jumlah test), `docs/mvp-scope.md` bila perlu.
  - 9 Des: DESIGN.md: entri Pengaturan › Kategori, Dialog kategori, Dialog hapus kategori (ditulis dari komponen yang merender, bukan dari plan), 20 ikon final di "Ikon dan gambar", pengecualian Urungkan di baris "Hapus" tabel States, "Daftar final ikon kategori bawaan" dihapus dari Keputusan terbuka. AGENTS.md: baris Categories, `categories` di daftar fitur, rujukan lama "`features/categories/` has `GET /api/categories`" diganti. README: fitur v0.3, 4 baris API baru + `isDefault`, aturan kategori, paragraf client state, 1.326 test, 39 file jest-axe, ringkasan axe Pengaturan, struktur. `docs/mvp-scope.md` tidak diubah (catatan 5 Des sudah menunjuk plan ini). `PagePlaceholder` tidak disebut lagi di dokumen mana pun selain plan lama.
- [x] `check.ps1` 2× (browser dan server ditutup), build dengan env CI + `npm run lighthouse` exit 0, `next start`: 0 `/api/` muat pertama Pengaturan, axe Pengaturan + 3 dialog × 390/1024/1440 × terang/gelap, alur nyata; self-review `git diff develop...HEAD`. Commit `docs(categories): document category management`.
  - 9 Des, sebelum mulai: tidak ada proses node, port 3000/3100 bebas; satu sesi Kleingeld lain terbuka tetapi idle. `check.ps1` run 1 (log `check-073623.log`): typegen, tsc, eslint, prettier exit 0, jest exit 1: 2 test grafik dashboard lewat 20 s (`monthly-trend` 30,1 s, `category-breakdown` 28,0 s per file), sisanya lulus; run 2 (`check-074032.log`) dan run 3 (`check-074352.log`) semua exit 0, **127 suite / 1326 test**, 0 `console.error`. Lihat "Yang tidak dicek" tentang test grafik.
  - Build dengan env placeholder CI exit 0 (`/settings` ◐ PPR, 3 route kategori ƒ); `npm run lighthouse` exit 0 (`/` dan `/login`, hanya peringatan INP `auditRan` karena tanpa interaksi).
  - Build lokal + `next start` (port 3000), akun demo: muat penuh `/settings`: 31 request, **0 ke `/api/`** (filter dicek bekerja: 22 request `_next`), console dan error halaman kosong. axe 24 kombinasi (halaman, dialog tambah, ubah, hapus × 390/1024/1440 × terang/gelap), tiap baris mencatat judul dialog yang terbuka dan skema warna yang aktif: **0 violation**; 1 incomplete `color-contrast` di dialog hapus (paragraf "Transaksi dan tagihannya dipindah…", tumpang tindih sebagian), diukur sendiri: 6,10:1 terang, 7,48:1 gelap. Tangkapan layar dilihat: 390 terang hapus, 1440 gelap hapus, 390 gelap tambah, 1024 terang tambah, tanpa teks terpotong atau tumpang tindih.
  - Alur nyata (1440 terang): tambah "Rumah" (ikon Rumah) → toast "Kategori ditambahkan", fokus ke Tambah kategori, baris urut nama; ubah → "Rumah tangga" (tipe tetap, hint ada) → "Kategori disimpan", fokus ke Ubah baris itu; hapus (tidak dipakai) → "Kategori dihapus", fokus ke "Ubah kategori Tagihan"; hapus "Kopi & jajan" (47 transaksi) tanpa pilihan → "Pilih kategori pengganti", `aria-invalid`, fokus di select; pilih Makan → "Kategori dihapus. 47 transaksi dipindah ke Makan.", fokus ke "Ubah kategori Makan"; Transaksi lewat sidebar (dokumen sama) tanpa "Kopi & jajan" di halaman maupun pilihan filter; console kosong. Data demo di-reset (keluar, masuk demo): 7 kategori pengeluaran + 3 pemasukan kembali. Browser ditutup, server dihentikan.
  - Self-review `git diff develop...HEAD` (54 file): tanpa `any`, cast, TODO, `console.log`, eslint-disable; `components/` dan `schemas/` tidak mengimpor dari `features/`; repo dibaca ulang (urutan cek hapus, scope user, patch tanpa `type`). Satu temuan kecil, tidak diubah: K-14.

### K7. Push
- [x] Push hanya setelah user setuju (bila izin push ditolak lagi, user yang push); draf PR di scratchpad; user membuka PR ke develop dan squash-merge; catatan merge di branch berikutnya.
  - Dipush 9 Des (`309d0d9`) setelah user setuju; PR #29 di-squash-merge oleh user → develop `a2b8bc8`; `git diff` develop dengan branch kosong, branch lokal dihapus, remote terhapus otomatis lalu di-prune. Hasil `ci` PR #29 belum kucek sendiri (dicek di task 22 Nov, A4).

## Diserahkan ke pembangun
- Nama file dan pembagian komponen di dalam `features/categories/components/`.
- Kata-kata toast/hint kecil selama arti dan aturan di atas tetap; lebar grid ikon per breakpoint (diukur).
- Urutan kategori tetap seperti `listCategories` (nama, `id-ID`).

## Yang tidak dicek di task ini
- K1: balapan dua koneksi (dua hapus yang menghabiskan satu tipe, dua nama yang sama beda huruf pada saat yang sama). Penguncian `.for("update")` tidak bisa dibuktikan di PGlite (satu koneksi); hanya dibaca dari kode.
- K1: transaksi baru yang disimpan tepat saat kategorinya dihapus. Menurut aturan Postgres, insert itu menunggu kunci lalu gagal di foreign key (jawaban 500, tidak ada data rusak); tidak dicoba.
- K5: hapus kategori yang sudah dihapus di tab lain (404): dialog menampilkan pesan server "Data tidak ditemukan" dan tetap terbuka; tidak ada test atau cek browser untuk jalur ini.
- K3 dan K5: test grafik dashboard (`monthly-trend`, `category-breakdown`) dua kali lewat batas 20 s pada run penuh pertama tepat sesudah dev server dan browser ditutup, lalu lulus di run berikutnya. Penyebabnya tidak dibuktikan (dugaan: mesin masih sibuk); cek akhir K6 dijalankan tanpa proses berat lain. **K6 membantah dugaan itu**: run pertama sesi 9 Des, tanpa dev server atau browser sebelumnya (tidak ada proses node), gagal dengan dua test yang sama, run 2 dan 3 lulus. Polanya kini "run penuh pertama dalam satu sesi"; dugaan baru (belum dibuktikan): cache transform Jest atau berkas Recharts masih dingin. Belum dicek apakah CI kena (CI selama ini lulus menurut user). Di luar task ini; layak diselidiki di task test 23 Nov.

## Catatan perbaikan
- **K-1, letak daftar ikon salah di rancangan pertama.** Rancangan menaruh `CATEGORY_ICONS` di `features/categories/`, padahal skema Zod (`schemas/`) dan `CategoryIcon` (`components/ui/`) memakainya dan keduanya tidak boleh mengimpor dari `features/` (`features/README.md`). Ketahuan saat menulis rencana implementasi; dipindah ke `schemas/category-icons.ts` sebelum ada kode.
- **K-2, pesan "tidak ada perubahan".** Rencana menulis "Tidak ada yang diubah"; skema update transaksi dan tagihan sudah memakai "Tidak ada perubahan", jadi kategori ikut itu (satu pesan untuk satu keadaan). Refine-nya diberi `when` (hanya jalan bila field lain valid), seperti `schemas/bill.ts`, karena test menunjukkan field `type` yang tidak dikenal memunculkan dua pesan.
- **K-3, cek nama dobel tanpa `lower()` di SQL.** Rencana menyebut `lower(name)` di SQL. Karena setiap tulis (tambah, ubah, hapus) kini lebih dulu mengunci semua kategori user bertipe sama (`lockType`, bukan hanya saat hapus), nama-nama itu sudah ada di memori dan dibandingkan dengan `toLowerCase()`, tanpa potongan SQL mentah. Penguncian pada tambah/ubah juga menutup balapan dua nama beda huruf antar permintaan aplikasi ini (belum dicek, lihat di atas). Constraint unik tetap penjaga terakhir (`onConflictDoNothing` saat tambah).
- **K-4, `isDefault` wajib di `CategoryDto`.** Sepuluh file test lain memakai daftar kategori bertipe `CategoryDto[]`; masing-masing diberi `isDefault: true` (tanpa perubahan perilaku). Trim nama hanya di skema; repo menerima input yang sudah di-parse.
- **K-5, tipe ikut di alasan penolakan repo.** Pesan 409 menyebut tipenya ("… kategori pengeluaran lain", "Ini satu-satunya kategori pemasukan …"), tetapi hasil repo K1 hanya membawa `reason`, sehingga PATCH tidak tahu tipenya tanpa query tambahan. Repo kini mengembalikan `CategoryProblem` (`duplicate` dan `last_of_type` membawa `type`); `CategoryWriteResult<Reason, Data>` dipakai juga untuk hapus. Test repo K1 disesuaikan dulu dan terlihat merah. `last_of_type` menjawab `fieldErrors: {}` + `formErrors: [pesan]` (bentuk error yang sama dengan 400).
- **K-6, sisa K3.** `PagePlaceholder` (`components/app-shell/page-placeholder.tsx`) tidak dipakai lagi di mana pun sesudah Pengaturan, jadi dihapus. Daftar satu tipe yang kosong (hanya mungkin untuk akun tanpa kategori sama sekali) menampilkan "Belum ada kategori pemasukan." alih-alih daftar kosong. Skeleton memakai 6 baris = jumlah kategori pengeluaran bawaan user baru. `fetchCategories` pindah ke `api/requests.ts` dan `categoryKeys` ke `api/keys.ts`; tiga impor lama disesuaikan.
- **K-7, refresh sesudah tambah.** Rencana: semua mutation memanggil `refreshAfterCategoryChange`. Kategori baru belum ada di transaksi, budget, atau tagihan mana pun, jadi tambah hanya memuat ulang `categoryKeys.all`; ubah memuat ulang keempatnya (dijaga test hook). Context editor K4 hanya berisi form (`editor`, `openCreate`, `openEdit`, `close`); bagian hapus (`deleting`, `deleted`, …) ditambahkan di K5 bersama pemakainya.
- **K-8, form ubah.** Hanya field yang berubah yang dikirim; tanpa perubahan, Simpan menutup dialog tanpa request (PATCH `{}` akan ditolak "Tidak ada perubahan"). Ikon lama di luar daftar kurasi = tidak ada radio terpilih + "Ikon lama tetap dipakai sampai kamu memilih yang lain.", dan PATCH nama saja tetap jalan.
- **K-9, tombol Tambah di HP kecil (diukur).** Di 320px "Tambah kategori" (184px) tidak muat di samping judul (ruang 246px) dan turun baris. Di bawah 360px labelnya "Tambah" (wireframe HP 09), di atasnya lengkap; terukur sebaris di 320, 359, 360, 390, 1024, 1440. Percobaan pertama memakai `sr-only` untuk kata "kategori": nama yang dihitung Chrome jadi "Tambahkategori" (spasi hilang), jadi tombol kini diberi `aria-label="Tambah kategori"` dan kata itu disembunyikan dengan `hidden`. Spasi di layar dicek dari tangkapan layar 390 sesudah resize.
- **K-10, kesalahan di test dan di mutation check.** (a) Test form pertama mengecek `expect(dialog).not.toBeInTheDocument()`, padahal `<dialog>` tetap terpasang dan hanya kehilangan `open`; diganti ke atribut `open` (pola `queryByRole` test budget). (b) Satu test menunggu teks "Makan" sesudah pindah ke tab Pemasukan. (c) Test ikon K3 ikut menghitung SVG pensil; dipersempit ke `svg[data-icon]`. (d) Saat mutation check, folder cadangan gagal dibuat sehingga empat mutasi menumpuk tanpa dipulihkan otomatis; tiap mutasi tetap terbukti merah, lalu keempatnya dikembalikan dengan tangan, dicek baris demi baris dan test hijau lagi (61/61).
- **K-11, refresh hanya daftar (`exact`).** Di K4 `refreshAfterCategoryChange` meng-invalidasi `categoryKeys.all` beserta semua key di bawahnya, termasuk pemakaian (`usage`). Sesudah hapus, pemakaian kategori yang baru dihapus ikut dimuat ulang selagi dialog masih terbuka dan server menjawab 404 (terbukti lewat mutation check: 4 test merah). Kini refresh dan tambah hanya memuat ulang daftar (`exact: true`); pemakaian selalu diminta ulang saat dialog dibuka (`staleTime: 0`) dan sesudah 409.
- **K-12, tombol kategori terakhir "Oke".** Rencana: hanya "Tutup". Tombol silang dialog sudah bernama "Tutup", jadi dua tombol bernama sama akan dibaca pembaca layar tanpa beda; tombol aksinya diberi nama "Oke".
- **K-13, probe axe K6 pertama tidak membuka dialog.** Skrip probe memakai selector `'button[aria-label="Tambah kategori"]'`; PowerShell 5.1 membuang kutip ganda saat meneruskannya ke `agent-browser`, sehingga klik gagal dan 18 baris "dialog" sebenarnya mengaudit halaman tanpa dialog. Ketahuan karena setiap baris mencatat judul dialog yang terbuka (`null`). Selector diganti ke kutip tunggal di dalam atribut, probe diulang: 24 baris dengan judul dialog yang benar. Hanya hasil ulang yang dipakai.
- **K-14, baris kosong di impor Pengaturan (minor, tidak diubah).** Di K3 impor `PagePlaceholder` dihapus dari `app/(app)/settings/page.tsx` dan menyisakan baris kosong di tengah blok impor `@/`. ESLint dan Prettier lolos dan perilaku tidak berubah; tidak diperbaiki di commit dokumen ini supaya commit tetap satu jenis. Bisa dirapikan saat file itu disentuh lagi.
