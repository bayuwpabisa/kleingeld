# Kleingeld: Design System v1

Sumber keputusan visual untuk semua halaman. Token di sini sama dengan yang ada di [app/globals.css](app/globals.css). Di kode, selalu pakai nama token (`bg-surface`, `text-fg-muted`), jangan hex mentah.

Wireframe acuan: [docs/wireframe/mvp-v1/](docs/wireframe/mvp-v1/). Cermin token untuk Figma: [docs/design-tokens/](docs/design-tokens/).

## Arah

**Tenang, rapi, dan angka jadi fokus**, dengan akar lokal.

- Referensi rasa: Monarch (banyak ruang, kartu ber-border, ringkasan angka di depan). Kleingeld sengaja berbeda: Monarch hangat dengan aksen oranye, sedangkan Kleingeld sejuk dengan aksen hijau tua dan lebih datar (border, bukan shadow).
- Warna utama **Pinus** diambil dari hijau uang kertas Rp20.000. Kleingeld berarti "uang receh", jadi warnanya sebaiknya terasa seperti uang, bukan biru/ungu SaaS.
- Boldness hanya dipakai di satu tempat: **tampilan angka Rupiah**. Sisanya tenang.

Kontras semua token dan palet grafik sudah dihitung (WCAG dan validator dataviz), bukan dikira-kira.

## Warna

Netral sedikit kehijauan supaya serasi dengan Pinus. Ada satu warna merek (Pinus), dua warna status (kuning dan merah), dan satu warna tambahan khusus grafik (indigo).

| Token (Tailwind) | Light | Dark | Peran |
|---|---|---|---|
| `canvas` | `#F7F8F7` | `#0F1312` | Latar app dan halaman |
| `surface` | `#FFFFFF` | `#171C1B` | Kartu, dialog, sheet, input |
| `surface-muted` | `#EFF1F0` | `#202725` | Area terisi (kartu saldo), skeleton, track meter, hover baris |
| `border` | `#DDE1DF` | `#2C3432` | Pembatas dan tepi kartu (dekoratif) |
| `border-strong` | `#848C89` | `#6B7572` | Tepi input, select, checkbox (wajib ≥3:1) |
| `fg` | `#161A19` | `#E8ECEA` | Teks utama, **nominal pengeluaran** |
| `fg-muted` | `#5B6461` | `#A3ADA9` | Label, meta, placeholder, teks sekunder |
| `primary` | `#0B6E5F` | `#4CC3AE` | Tombol utama, link, nav aktif, fokus |
| `primary-hover` | `#095A4E` | `#6FD3C1` | Hover/pressed tombol utama |
| `primary-soft` | `#E3F1EE` | `#14302B` | Latar nav aktif, chip terpilih, banner info |
| `on-primary` | `#FFFFFF` | `#0F1312` | Teks di atas `primary` |
| `income` | = `primary` | = `primary` | **Nominal pemasukan** di daftar dan tabel (lihat Angka Rupiah) |
| `warning` | `#8A5300` | `#F2B54A` | Teks status "hampir habis" (≥80%) |
| `warning-fill` | `#B87500` | `#F2B54A` | Isi meter budget ≥80% |
| `warning-soft` | `#FBF0DC` | `#33280F` | Latar banner peringatan |
| `danger` | `#C2362F` | `#F0736A` | "Lewat batas" (>100%), error, aksi Hapus |
| `danger-soft` | `#FBE9E7` | `#3A1D1B` | Latar banner error |
| `on-danger` | `#FFFFFF` | `#0F1312` | Teks di atas `danger` |

Aturan:
- **Satu hijau di seluruh UI.** Tombol dan pemasukan memakai `primary` yang sama. Pengecualiannya hanya seri grafik, yang memakai versi Pinus lebih jenuh (lihat Grafik). Pengeluaran tetap `fg` (netral). Merah hanya untuk lewat batas, error, dan hapus, supaya peringatan tetap menonjol.
- Status tidak boleh hanya warna. Setiap status punya **ikon dan label teks** ("85% · hampir habis", "112% · lewat batas").
- Kontras sudah dihitung untuk semua pasangan di atas: teks ≥4.5:1, batas UI dan isi meter ≥3:1, di kedua mode.

### Alternatif yang dipertimbangkan dan ditolak

**Langsung ala Monarch** (latar abu hangat, aksen oranye `#C84A1C`/`#E85D2A`, pemasukan hijau terpisah). Ditolak karena: (1) oranye, kuning, dan merah berdekatan, sehingga peringatan budget (fitur inti) kurang menonjol, (2) oranye terang dengan teks putih tidak lolos 4.5:1, (3) terlalu mirip Monarch.

## Grafik

| Token | Light | Dark | Peran |
|---|---|---|---|
| `chart-income` | `#00806A` | `#2FA08C` | Seri pemasukan |
| `chart-expense` | `#4F6BD8` | `#7C8CEB` | Seri pengeluaran, dan bar per kategori |

- Dicek dengan validator dataviz di kedua mode: lolos lightness band, chroma, CVD (ΔE ≥14), normal vision (ΔE ≥18), dan kontras ≥3:1. Warna seri sengaja lebih jenuh daripada warna UI karena seri grafik butuh chroma ≥0.10. Abu netral untuk pengeluaran gagal (tidak terbedakan oleh pembaca protan).
- **Tren bulanan**: bar berkelompok, pemasukan vs pengeluaran per bulan, 6 bulan (bulan berjalan + 5 sebelumnya; bulan tanpa transaksi = Rp0). Ada legend (2 seri) dan label nilai hanya di bulan berjalan. Kalau pemasukan dan pengeluaran bulan ini hampir sama, kedua label akan bertumpuk (di 320–1440px label lebih lebar daripada jarak antar bar). Karena itu, bila puncak kedua bar berselisih kurang dari satu baris label (16px), label bar yang lebih rendah naik ke atas label lainnya; bila sama tinggi, label pengeluaran yang naik. Ruang di atas grafik cukup untuk dua baris label, juga saat bar mencapai puncak sumbu (diukur). Sumbu Y memakai angka ringkas ("6,4 jt"); tooltip dan tabel memakai nominal penuh.
- **Per kategori** (judul kartu "Pengeluaran per kategori", pengeluaran bulan ini): **bar horizontal berperingkat, bukan donut**. Satu warna (`chart-expense`), terbesar di atas, maksimal 5 kategori + "Lainnya". Alasannya, kategori buatan user jumlahnya tidak terbatas dan donut buruk untuk membandingkan nilai yang mirip. Akibatnya, **kategori tidak butuh warna sendiri**, cukup ikon.
  - Tepat 6 kategori tampil semua (6 bar bernama, bukan "Lainnya" berisi satu kategori). Mulai 7 kategori: 5 terbesar + **"Lainnya (N kategori)"**, selalu di akhir walau lebih besar dari kategori kelima.
  - Nama kategori **di atas bar** (dipotong "…" bila tidak muat; nama lengkap di tooltip dan tabel), nominal ringkas di ujung bar ("3,2 jt"). Bar 14px, baris 47px, minimal 2px supaya kategori kecil tetap terlihat di samping nominal sangat besar.
  - Tooltip: nominal penuh, jumlah transaksi, dan porsi bulan ini ("49% bulan ini"; di bawah 1% ditulis "<1%").
- Grid dan sumbu memakai `border` dan `fg-muted`. Teks di grafik memakai token teks, bukan warna seri. Satu sumbu Y saja.
- Setiap grafik punya tooltip saat hover/fokus dan tombol **"Lihat tabel"** (label pendek: "Lihat sebagai tabel" keluar 34px dari kartu "Pengeluaran per kategori" di HP 320px, diukur).
- **Kartu grafik dashboard** ([chart-card.tsx](features/dashboard/components/chart-card.tsx)): judul `text-xl` dan tombol quiet primary `sm` di satu baris, lalu isi setinggi tetap (`h-72`) untuk grafik, tabel, dan semua state, jadi kartu tidak berubah tinggi saat data datang atau saat ditukar ke tabel (diukur: di HP 370px bila judul satu baris, 394px bila judul turun dua baris; mulai 1024px 386px; skeleton sama tinggi).
  - "Lihat tabel" **menukar grafik dengan tabel di tempat yang sama**; labelnya lalu "Lihat grafik". Labelnya menyebut apa yang tampil berikutnya, jadi tanpa `aria-pressed`. Pilihan ini boleh bertahan saat pindah halaman (preferensi tampilan).
  - Tabel Tren: Bulan · Pemasukan · Pengeluaran (kolom Saldo tidak muat di HP 390px dan grafiknya hanya dua seri). Tabel kategori: Kategori · Nominal · Porsi. Tabel muat di 320px; nominal sangat panjang menggeser tabel di dalam region yang bisa difokus.
  - Selama memuat, tempat tombol disimpan dengan salinan tak terlihat, supaya judul yang turun 2 baris di 320px tidak membuat kartu memanjang saat data datang.
  - Kosong: "Belum ada transaksi dalam 6 bulan terakhir." (Tren) dan "Belum ada pengeluaran bulan ini." (kategori), `EmptyState bare` tanpa tombol tabel. Gagal: `ErrorState bare` dengan "Coba lagi". Offline: `EmptyState bare` "Kamu sedang offline. Grafik dimuat otomatis saat koneksi kembali." Semuanya di dalam kartu.
- **Urutan dan kolom**: ringkasan → Tren → Per kategori → grid bawah, **di semua lebar** (wireframe HP menaruh Per kategori di atas Tren; tidak diikuti karena urutan Tab harus sama dengan urutan visual). Bertumpuk di bawah 1280px, **berdampingan 1:1 mulai 1280px**. Wireframe 2/3 + 1/3 tidak dipakai: kartu kategori hanya 235px di 1024px, dan di 1280/1440px judulnya turun 2 baris sehingga isinya mulai 24px lebih rendah dari Tren (diukur).
- **Pembaca layar dan keyboard**: setiap grafik ada di `<figure>` yang dinamai kalimat ringkasan (`figcaption` sr-only). Tren: rentang bulan, bulan tertinggi tiap seri, dan angka bulan ini (semua angka ada di tabel). Per kategori: total bulan ini lalu setiap bar dari yang terbesar dengan porsinya. Grafik bisa difokus (ring fokus terlihat); panah memindah tooltip antar bar: kiri/kanan di Tren, **bawah/atas** di Per kategori (urutan baris dari atas). Tooltip `role="status"`.

## Tipografi

Satu keluarga: **Geist Sans** (variable font, dimuat lewat `next/font`, satu file untuk semua weight). Tanpa monospace.

| Token Tailwind | Ukuran / line height | Dipakai untuk |
|---|---|---|
| `text-xs` | 12 / 16 | Badge, label kecil, tanggal di chip |
| `text-sm` | 14 / 20 | Meta, label input, tabel, teks sekunder |
| `text-base` | 16 / 24 | Body, input, tombol |
| `text-lg` | 18 / 28 | Judul kartu, judul dialog mobile |
| `text-xl` | 20 / 28 | Judul section, judul dialog |
| `text-2xl` | 24 / 32 | Nominal di kartu ringkasan (mengecil untuk nominal panjang, lihat Kartu ringkasan transaksi), judul halaman mobile |
| `text-3xl` | 30 / 36 | Judul halaman desktop, nominal saldo mobile |
| `text-4xl` | 36 / 40 | Hero landing (mobile), nominal di form |
| `text-5xl` | 48 / 52 | Hero landing (desktop) |

- Weight: 400 (body), 500 (label, tombol, nav), 600 (judul, nominal). Tidak memakai 700 atau lebih.
- Judul: tracking `-0.01em` untuk ukuran ≥24px. Sentence case, tidak ada ALL CAPS.
- Panjang baris paragraf maksimal ~70 karakter (`max-w-prose`).

### Angka Rupiah (elemen khas)

Semua nominal ditampilkan lewat satu komponen `Money` supaya konsisten:
- `tabular-nums`, weight 600.
- Prefix **"Rp" lebih kecil** (≈0.6em), weight 500, warna `fg-muted`, sejajar baseline angka. Angkanya yang dibaca, mata uangnya tidak berteriak.
- **Tanda dan warna** (satu-satunya tempat aturan ini ditulis). Tanda dan warna selalu berpasangan:

  | Konteks | Pemasukan | Pengeluaran |
  |---|---|---|
  | Daftar dan tabel (pemasukan dan pengeluaran bercampur) | "+", warna `income` | "−", warna `fg` |
  | Kartu ringkasan berlabel (Pemasukan, Pengeluaran, Total budget, dan sejenisnya) | tanpa tanda, `fg` | tanpa tanda, `fg` |
  | Saldo (pemasukan − pengeluaran) | positif: tanpa tanda, `fg` | negatif: "−", tetap `fg` (merah hanya untuk lewat batas dan error) |

  "−" memakai U+2212, bukan hyphen.
- Format: `Intl.NumberFormat("id-ID")`, tanpa desimal. Nilai disimpan sebagai integer.
- Untuk pembaca layar: label lengkap, misalnya "pengeluaran 35.000 rupiah".

## Spacing dan layout

- Skala Tailwind berbasis 4px. Jarak umum: 8 (dalam komponen), 12–16 (antar elemen kartu), 24 (antar kartu/section di app), 64–96 (antar section landing).
- **Mobile (mulai dari 0)**: gutter 20px, header atas 56px, bottom nav 64px + FAB tengah, konten 1 kolom.
- **Desktop (`lg` ≥1024px)**: sidebar 240px tetap, konten dengan padding 32px dan lebar maksimal 1200px, grid 12 kolom untuk dashboard.
- Landing: kontainer 1280px, teks hero rata kiri, gambar di kanan (desktop) atau di bawah CTA (mobile).
- Dialog: lebar 480–560px (desktop). Di mobile, form menjadi halaman penuh dan konfirmasi menjadi bottom sheet.

## Bentuk dan kedalaman

| Elemen | Radius | Tailwind |
|---|---|---|
| Input, select, tombol, item nav | 8px | `rounded-lg` |
| Kartu, banner | 12px | `rounded-xl` |
| Dialog, bottom sheet, gambar hero | 16px | `rounded-2xl` |
| Chip, segmented control, badge, avatar, FAB | penuh | `rounded-full` |

- Kartu **datar**: `bg-surface border border-border`, tanpa shadow.
- Shadow hanya untuk elemen yang melayang: dialog, sheet, popover, toast (`shadow-overlay`). Scrim dialog `rgb(0 0 0 / 0.4)`.
- Tanpa gradient dekoratif dan tanpa glassmorphism.

## Komponen

Semua komponen punya state: default, hover, `focus-visible` (outline 2px `primary`, offset 2px, global di `globals.css`), disabled (opacity 50%, `cursor-not-allowed`), dan busy jika memicu request.

- **Ukuran kontrol**: dua ukuran, supaya kontrol yang sebaris selalu sejajar.

  | Ukuran | Desktop | Mobile | Dipakai untuk |
  |---|---|---|---|
  | `md` | 40px (`h-10`) | 44px (`h-11`) | Tombol, input, select, segmented control, dropdown chip di toolbar (sebaris dengan kolom cari) |
  | `sm` | 32px (`h-8`) | 32px (`h-8`) | Tombol Bayar, pagination, chip filter mobile (di baris sendiri) |

  Baris yang mencampur ukuran memakai `items-center`. Batas minimal di mobile ada di bagian Aksesibilitas (aksi utama 44px).
- **Status terpilih**: setiap status punya pembeda yang kontrasnya ≥3:1 atau pembeda non-warna, bukan hanya latar lembut.
  - Nav (sidebar dan bottom nav): `text-primary`, `font-medium`, stroke ikon 2.25, dan bar 3px `bg-primary` (lihat Navigasi).
  - Chip: `bg-primary-soft border-primary text-primary`. Border primary 6.16:1 terhadap `surface`.
  - Segmented control: pill aktif ber-border `border-strong` dan teks lebih tebal (lihat Segmented control).
- **Button**
  - `primary`: `bg-primary text-on-primary`, hover `bg-primary-hover`. Satu per area.
  - `secondary`: `bg-surface border border-border-strong text-fg`, hover `bg-surface-muted`.
  - `quiet`: teks saja (`text-fg` atau `text-primary`), hover `bg-surface-muted`.
  - `danger`: `bg-danger text-on-danger`, khusus konfirmasi hapus. "Hapus transaksi" di form memakai quiet dengan `text-danger`.
  - Ukuran `md` (lihat Ukuran kontrol). Saat busy: disabled + spinner kecil, label tetap.
- **Input, select, textarea**: `bg-surface border border-border-strong`, input dan select berukuran `md`, textarea minimal 88px, label di atas (`text-sm font-medium`), error di bawah (`text-sm text-danger` + ikon), border jadi `danger`.
- **Input nominal**: `text-4xl` dengan komponen Money, tanpa kotak, hanya border bawah `border-strong`, `inputmode="numeric"`.
- **Segmented control** (Pengeluaran/Pemasukan, Terang/Gelap/Sistem, jenis tagihan): track `surface-muted`, ukuran `md`. Item tidak aktif: teks `fg-muted` weight 400. Item aktif: pill `bg-surface` dengan border `border-strong` (3.45:1 terhadap pill, 3.04:1 terhadap track) dan teks `fg` weight 500, tanpa shadow. Pakai `role="radiogroup"`.
- **Chip/filter** ([components/ui/chip.tsx](components/ui/chip.tsx)): `rounded-full border border-border`, ukuran sesuai tabel Ukuran kontrol, terpilih `bg-primary-soft border-primary text-primary` tanpa menebal (select native selebar opsinya, teks tebal akan terpotong). Dropdown chip (`ChipSelect`) adalah `<select>` native dengan ikon chevron, selebar opsi terpanjangnya. Lebarnya sengaja tetap (tanpa `field-sizing: content`), supaya memilih opsi tidak menggeser chip setelahnya. Pilihan tunggal sebaris (Semua / Pemasukan / Pengeluaran) memakai `ChipRadioGroup`, radio native dengan panah kiri/kanan. Kalau ruangnya kurang (HP sempit, ±320px), chip-nya turun baris; chip tidak menyempit, jadi labelnya tidak terpotong. Nama aksesibel chip ada di `aria-label` ("Periode", "Kategori", "Urutkan"), karena opsi yang terpilih sudah menyebut isinya.
- **Toolbar transaksi**: cari (label tersembunyi "Cari transaksi", ikon kaca pembesar, tombol hapus), lalu chip Periode (Semua waktu, 12 bulan terakhir, Rentang tanggal… yang membuka input Dari/Sampai), Kategori, Urutkan, dan tipe. Mulai 1440px semuanya satu baris (wireframe 04); kalau label rentang yang panjang membuat chip ter-wrap, kotak cari tetap sejajar baris atas. Di bawah 1440px (termasuk HP), kotak cari selebar penuh di baris sendiri, lalu chip di bawahnya. Tipe rata kanan mulai 1024px; di HP tipe rata kiri seperti chip lain di atasnya. Urutan DOM sama di semua lebar, jadi urutan Tab selalu mengikuti urutan visual. Semua pilihan tersimpan di URL.
- **Kartu ringkasan**: label `text-sm text-fg-muted`, nominal `text-2xl` Money (di kartu yang berdampingan dengan ruang sempit, ukurannya mengikuti panjang angka, lihat Kartu ringkasan transaksi), keterangan `text-sm text-fg-muted`. Kartu saldo mobile memakai `bg-surface-muted`.
- **Baris transaksi**: ikon kategori dalam lingkaran 40px `bg-surface-muted`, judul `text-base`, kategori `text-sm text-fg-muted` (di list tanpa judul hari, tanggal di depan: "1 Nov · Makan", tahun hanya kalau bukan tahun ini, supaya yang terpotong di layar sempit adalah kategori, bukan tanggal), nominal rata kanan. Seluruh baris bisa diklik/ditekan (membuka form ubah).
- **Baris tagihan** ([bill-row.tsx](features/bills/components/bill-row.tsx), dipakai halaman Tagihan, dialog bayar, dan kartu dashboard): blok tanggal 48px `bg-surface-muted rounded-lg` (tanggal jatuh tempo `text-lg` 600, bulan `text-xs fg-muted`, [date-block.tsx](features/bills/components/date-block.tsx)), nama `font-medium` (dipotong "…", nama lengkap di `title`), keterangan `text-sm`, lalu di kanan nominal dengan tombol **"Bayar"** (`primary`, ukuran `sm` 32px, nama aksesibel "Bayar Paket data") di bawahnya. Baris `py-3`: 72px tanpa Bayar, 84px dengan Bayar; skeleton sama tinggi.
  - Keterangan baris yang belum dibayar: status jatuh tempo, lalu "· Tagihan bulanan" atau "· Cicilan 4 dari 12" (angsuran berikutnya). Status: "Jatuh tempo 5 Des" (tahun hanya bila bukan tahun ini, "5 Jan 2027"), "Jatuh tempo besok", "Jatuh tempo hari ini"; yang terlambat `danger` `font-medium` + ikon lingkaran-seru: "Terlambat 19 hari", mulai 2 bulan "2 bulan terlambat". Status tidak pernah dipotong (`shrink-0 max-w-full`): jenis tagihan yang mengalah dan dipotong. Hanya bila kolomnya lebih sempit daripada statusnya (±320px), status turun 2 baris (baris 88px). Bobot `flex-shrink` tidak cukup: status tetap kehilangan beberapa piksel dan turun baris di 390px (diukur).
  - Baris yang sudah dibayar: tanggal jatuh tempo bulan ini, nominal yang **dibayar** (bisa beda dari nominal tagihan), keterangan "Dibayar 8 Nov · Tagihan bulanan" atau "Dibayar 12 Nov · angsuran 8 dari 12" (angsuran yang dibayar bulan ini), tanpa Bayar.
- **Meter budget**: track 8px `bg-surface-muted` `rounded-full`.

  | State | Isi | Label | Kartu |
  |---|---|---|---|
  | < 80% | `primary` | "45% terpakai", `fg-muted` | border biasa |
  | ≥ 80% | `warning-fill` | ikon segitiga + "85% · hampir habis", `warning` | border `warning-fill` |
  | > 100% | `danger` (penuh) | ikon lingkaran-seru + "112% · lewat batas", `danger` | border `danger` |

  Elemen: `role="meter"` dengan `aria-valuenow`, `aria-valuemax`, `aria-valuetext` ([budget-meter.tsx](features/budgets/components/budget-meter.tsx)). Meter dinamai nama kategori (`aria-labelledby`), `aria-valuetext` = label ("85% · hampir habis"), dan `aria-valuenow` dibatasi 100 supaya tetap dalam rentang `aria-valuemin` 0 – `aria-valuemax` 100; seberapa jauh lewat batas disebut oleh labelnya.
  - Level dihitung dengan bilangan bulat ([budget-status.ts](features/budgets/budget-status.ts)): lewat batas bila terpakai > batas, hampir habis bila terpakai ≥ 80% batas. Persen di label dibulatkan **ke bawah**, kecuali saat lewat batas dibulatkan **ke atas**, supaya angka tidak bertentangan dengan warnanya: 79,6% → "79% terpakai", tepat 80% → "80% · hampir habis", tepat 100% → "100% · hampir habis", 100,2% → "101% · lewat batas".
  - Kartu budget (dipakai halaman Budget, pratinjau di dialog, dan kartu dashboard): `rounded-xl border bg-surface p-4`, border per level seperti tabel di atas. Isinya nama kategori (dipotong "…") + label status di satu baris, meter, lalu "Rp1.059.000 dari Rp1.250.000" `text-sm fg-muted`. Tinggi 110px di semua lebar; skeleton sama tinggi.
- **Halaman Budget** ([budgets.tsx](features/budgets/components/budgets.tsx), wireframe 05): header "Budget" + "Batas pengeluaran per kategori bulan ini." + tombol primary **Buat budget** (satu-satunya aksi tambah, di semua lebar; tile "+ Tambah kategori budget" di wireframe tidak dibuat). Lalu:
  - Ringkasan **Total budget** ("N kategori") · **Terpakai** ("N% dari total") · **Sisa** ("untuk 5 hari lagi", hari terakhir "untuk hari ini"; bila negatif "melewati total budget"), memakai pola Kartu ringkasan dashboard ([summary-item.tsx](components/summary-item.tsx)): di HP satu kartu `bg-surface-muted` ("Total budget bulan ini" besar, Terpakai dan Sisa di bawahnya), mulai `lg` tiga kartu. Meter total di kartu HP (wireframe) tidak dibuat, karena desktop tidak punya.
  - Banner bila ada kategori ≥80%: `bg-warning-soft border-warning-fill`, ikon segitiga `warning`, "2 kategori perlu perhatian: Makan hampir habis (85%) dan Transport lewat batas (112%)." (urutan sama dengan kartu).
  - Grid kartu budget, urut nama: 1 kolom di HP, 2 kolom mulai 640px, 3 kolom mulai 1280px (dua-duanya breakpoint arbitrer). Seluruh kartu bisa diklik dan membuka dialog **Atur budget**: tombol `absolute inset-0` ("Atur budget Makan", juga `title`, jadi nama yang terpotong tetap terbaca saat hover) diletakkan di samping isi kartu, bukan membungkusnya, supaya judul dan meter tetap terbaca sendiri oleh pembaca layar. Ring fokus mengelilingi seluruh kartu; hover menggarisbawahi nama. Karena teks kartu tertutup tombol (transparan), axe tidak bisa menilai kontrasnya (`incomplete`, bukan pelanggaran); diukur sendiri terhadap `surface`: terang ≥5,44:1, gelap ≥6,05:1.
  - Hanya bulan berjalan, tanpa navigasi bulan (wireframe 05 punya; ditunda). Batas berlaku setiap bulan sampai diubah atau dihapus.
  - States: kosong "Belum ada budget. Atur batas per kategori supaya pengeluaran tetap terkontrol." + **Buat budget** (tanpa ringkasan); gagal "Budget gagal dimuat. Periksa koneksi lalu coba lagi." + **Coba lagi**; offline "Kamu sedang offline. Budget dimuat otomatis saat koneksi kembali."; skeleton = ringkasan + 3 kartu dengan tinggi yang sama.
- **Dialog budget** ([budget-form.tsx](features/budgets/components/budget-form.tsx), wireframe 10): `Dialog` di semua lebar (bottom sheet di HP, 560px di tengah di desktop), tanpa halaman sendiri di HP dan tanpa field "Bulan". Judul **Buat budget** / **Atur budget**.
  - **Kategori**: saat buat, `Select` berisi kategori pengeluaran yang belum punya budget (kategori pemasukan tidak bisa diberi budget); saat ubah, kategori tampil tetap dengan ikonnya (ganti kategori = hapus lalu buat baru). Semua kategori sudah punya budget → dialog hanya menulis "Semua kategori pengeluaran sudah punya budget."
  - **Batas per bulan**: Input nominal, aturan sama dengan nominal transaksi.
  - **Pemakaian bulan ini**: pratinjau kartu budget yang berubah saat batas diketik. Sebelum kategori dipilih "Pilih kategori untuk melihat pemakaiannya bulan ini.", tanpa batas yang valid "Rp… terpakai bulan ini". Semua state setinggi kartu (110px), jadi dialog tidak melompat.
  - Catatan `bg-surface-muted`: "Peringatan muncul saat pemakaian mencapai 80% dan saat melewati batas."
  - Tombol: **Hapus budget** (quiet danger, hanya saat ubah) · **Batal** · **Simpan budget**. Desktop: Hapus di kiri, Batal · Simpan di kanan; HP: Simpan penuh di atas, lalu Batal, lalu Hapus.
  - Tidak optimistic: Simpan busy sampai server menjawab, lalu dialog tertutup + toast "Budget disimpan" (kartu sudah diperbarui saat dialog hilang). Gagal tidak memakai toast: kategori yang sudah punya budget → "Kategori ini sudah punya budget" di bawah field Kategori; alasan lain di atas tombol; jaringan/server → "Budget gagal disimpan. Periksa koneksi lalu coba lagi."
  - Hapus budget → "Hapus budget ini?" (kategori + "Batas per bulan" + nominal, "Transaksi Makan tidak ikut terhapus, hanya batas dan peringatannya.") → **Hapus** busy sampai server menjawab → toast "Budget dihapus" · **Urungkan** → "Budget dikembalikan".
- **Kartu Budget (dashboard)** ([budget-overview.tsx](features/dashboard/components/budget-overview.tsx), wireframe 03): pola Transaksi terbaru (judul "Budget" `text-xl` + "Lihat semua" ke Budget), lalu 3 budget yang paling perlu perhatian: lewat batas, lalu hampir habis, lalu persen tertinggi. Kartunya sama dengan halaman Budget, tapi tidak bisa diklik (wireframe tanpa aksi per item). Judul tetap "Budget" di semua lebar (wireframe HP menulis "Budget hampir habis", padahal isinya 3 teratas). Kosong: "Belum ada budget." + **Atur budget** ke halaman Budget; gagal dan offline seperti kartu dashboard lain.
- **Halaman Tagihan** ([bills.tsx](features/bills/components/bills.tsx), wireframe 06): header "Tagihan & cicilan" + "Jangan sampai telat bayar." + tombol primary **Tambah tagihan**. Bulan tagihan berjalan **berurutan**: bulan berikutnya yang harus dibayar selalu bulan tertua yang belum dibayar, jadi bulan yang terlewat tetap "Terlambat" sampai ditandai dibayar. Isi:
  - Ringkasan dengan pola Kartu ringkasan dashboard ([summary-item.tsx](components/summary-item.tsx)): **Jatuh tempo bulan ini** = tagihan bulan ini yang belum dibayar ("1 tagihan belum dibayar", 0 → "Semua sudah dibayar"); **Sudah dibayar** = jumlah yang dibayar bulan ini ("5 dari 6 tagihan"); **Cicilan aktif** = cicilan yang belum lunas ("1 cicilan", "sisa Rp2.400.000", tanpa cicilan aktif "Tidak ada sisa cicilan"). Di HP satu kartu `bg-surface-muted` (Jatuh tempo besar, dua lainnya di bawahnya), mulai `lg` tiga kartu.
  - Tiga bagian, masing-masing judul `h2` + daftar: **Belum dibayar** (Baris tagihan dengan Bayar, terdekat dulu, jadi yang terlambat di atas, lalu nama), **Sudah dibayar bulan ini** (urut jatuh tempo, lalu nama), **Cicilan** (semua cicilan, yang lunas terakhir). Tagihan yang bulan ini sudah dibayar hanya muncul di Sudah dibayar, kecuali bila bulan yang lebih tua masih belum dibayar (pembayarannya dihapus belakangan): saat itu muncul di kedua bagian. Di bawah `lg` bagian tanpa bingkai (wireframe HP); mulai `lg` kartu `rounded-xl border bg-surface p-6`. Mulai 1280px dua kolom: kiri Belum dibayar + Sudah dibayar, kanan Cicilan (24rem); di bawahnya bertumpuk. Urutan DOM sama di semua lebar.
  - Nama tagihan adalah tombol "Ubah tagihan {nama}" yang membuka dialog ubah (hover menggarisbawahi). Bukan tombol selebar baris seperti kartu Budget, karena baris punya tombol Bayar sendiri.
  - **Kartu cicilan** `rounded-xl border bg-surface p-4` (1 kolom, 2 kolom mulai 640px, kembali 1 kolom di kolom kanan mulai 1280px): nama + "66% lunas" (persen dibulatkan ke bawah, jadi 100% hanya saat lunas) atau ikon centang `primary` + "Lunas"; meter seperti meter budget, selalu `primary` (`role="meter"`, dinamai nama cicilan, `aria-valuetext` = label); "8 dari 12 angsuran dibayar"; pasangan label–nilai "Sisa · Rp2.400.000" dan status jatuh tempo · nominal angsuran (lunas: "Semua angsuran sudah dibayar"). Nominal di kanan dan tidak pernah dipotong; kalimat dalam satu baris dengan nominal di ujungnya sempat memotong nominal di 390px.
  - States: kosong "Belum ada tagihan. Catat tagihan rutin dan cicilan supaya tidak telat bayar." + **Tambah tagihan** (tanpa ringkasan); per bagian "Semua tagihan bulan ini sudah dibayar.", "Belum ada tagihan yang dibayar bulan ini.", "Belum ada cicilan."; gagal "Tagihan gagal dimuat. Periksa koneksi lalu coba lagi." + **Coba lagi**; offline "Kamu sedang offline. Tagihan dimuat otomatis saat koneksi kembali."; skeleton = ringkasan, 3 baris dengan Bayar, 2 baris, 1 kartu cicilan, tingginya sama.
  - Menyimpang dari wireframe 06: tanpa chip Akan datang / Lunas / Cicilan (bagian menggantikannya); kartu "Kalender November" dicoret di review wireframe.
- **Dialog tagihan** ([bill-form.tsx](features/bills/components/bill-form.tsx), wireframe 11): `Dialog` di semua lebar (bottom sheet di HP). Judul **Tambah tagihan** / **Ubah tagihan**.
  - **Jenis**: segmented control Tagihan bulanan / Cicilan saat tambah; saat ubah tampil sebagai teks (jenis lain = tagihan baru).
  - **Nama** (1–60 karakter), **Nominal per bulan** (Input nominal besar seperti form Budget, bukan kotak seperti wireframe; karena itu Nama dan Nominal tidak sebaris), **Kategori** (kategori pengeluaran saja, tanpa pilihan awal: "Pilih kategori") | **Jatuh tempo** ("Setiap tanggal 1" … "31"; mulai 29 hint "Di bulan yang lebih pendek, jatuh tempo di hari terakhir bulan itu."), dua kolom mulai `lg`.
  - Khusus Cicilan: **Jumlah angsuran** (2–120) | **Sudah dibayar** (kosong = 0, hint "Angsuran yang dibayar sebelum dicatat di sini."), selalu dua kolom (wireframe HP). Bulan pertama tidak dipilih: dihitung server, bulan jatuh tempo berikutnya mulai hari ini.
  - Kotak info `bg-surface-muted` + ikon info: "Tidak ada pembayaran otomatis. Transaksi pengeluaran dibuat saat kamu menandai tagihan sudah dibayar."
  - Tombol seperti dialog budget: **Hapus tagihan** (quiet danger, hanya saat ubah) · **Batal** · **Simpan tagihan**.
  - Tidak optimistic, gagal tidak memakai toast (pola dialog budget): validasi atau penolakan server pada field → pesan di bawah field-nya + fokus ke field pertama yang salah (urutan tampil), mis. "Lebih sedikit dari angsuran yang sudah dibayar" di Jumlah angsuran; alasan lain di atas tombol; jaringan/server → "Tagihan gagal disimpan. Periksa koneksi lalu coba lagi." Sukses → dialog tertutup + toast "Tagihan disimpan".
  - Hapus tagihan → "Hapus tagihan ini?" (ikon kategori, nama, "Tagihan bulanan · setiap tanggal 5" / "Cicilan · 7 dari 12 dibayar", nominal, lalu "Pembayaran yang sudah tercatat tetap ada di Transaksi.") → **Hapus** busy → toast "Tagihan dihapus" · **Urungkan** → "Tagihan dikembalikan". Urungkan mengembalikan tagihan yang **sama persis** (id, bulan pertama, bulan terlambat, pembayaran yang masih ada tertaut lagi), bukan tagihan baru.
- **Dialog bayar** ([pay-bill-dialog.tsx](features/bills/components/pay-bill-dialog.tsx), wireframe 12): judul **Tandai sudah dibayar?**. Isi: Baris tagihan tanpa Bayar (blok tanggal bulan yang dibayar, nama, "November 2026 · Tagihan bulanan" dengan bulan di depan dan tanpa dipotong, karena bulan itu inti dialog ini; nominal tagihan); kotak `bg-surface-muted` **Transaksi yang akan dibuat** (Tipe Pengeluaran, Kategori); **Nominal** (Input nominal, terisi nominal tagihan, bisa diubah untuk tagihan yang berubah tiap bulan seperti listrik; karena itu nominal tidak ditulis lagi di kotak transaksi seperti di wireframe); **Tanggal bayar** (default hari ini); catatan sesudah bayar "Tagihan berikutnya jatuh tempo 10 Des 2026.", "Setelah ini, November 2026 masih terlambat." atau "Ini angsuran terakhir. Cicilan lunas setelah dibayar."; **Batal** · **Tandai dibayar**.
  - Bulan yang dibayar bukan field: selalu bulan tertua yang belum dibayar.
  - Tidak optimistic: Tandai dibayar busy sampai server menjawab, lalu dialog tertutup + toast "Tagihan ditandai dibayar. Transaksi dibuat." · **Urungkan** (menghapus transaksinya → "Tagihan kembali belum dibayar"). Gagal di dalam dialog: field nominal/tanggal di bawah field-nya; bulan yang sementara itu sudah dibayar → "Periode ini sudah dibayar atau bukan giliran berikutnya"; jaringan → "Tagihan gagal ditandai dibayar. Periksa koneksi lalu coba lagi."
  - Fokus sesudah bayar: tombol Bayar hilang karena tagihannya pindah, jadi fokus pindah ke nama tagihan itu di "Sudah dibayar bulan ini" (tombol Bayar-nya bila masih ada bulan terlambat). Dipindah satu frame setelah dialog tertutup, karena selama `<dialog>` modal halaman di belakangnya `inert`.
- **Kartu Tagihan terdekat (dashboard)** ([bill-overview.tsx](features/dashboard/components/bill-overview.tsx), wireframe 03): pola Transaksi terbaru (judul "Tagihan terdekat" `text-xl` + "Lihat semua" ke Tagihan), lalu 3 tagihan pertama dari Belum dibayar (terlambat dulu), masing-masing Baris tagihan dengan Bayar yang membuka dialog bayar di dashboard. Nama bukan tombol (tanpa dialog ubah di dashboard). Kolom ketiga grid bawah. Kosong: "Belum ada tagihan." + **Catat tagihan** ke halaman Tagihan; semua dibayar: "Semua tagihan bulan ini sudah dibayar."; gagal dan offline seperti kartu dashboard lain. Fokus sesudah bayar: Bayar tagihan itu bila masih di 3 teratas, kalau tidak judul kartu (`tabIndex={-1}`), karena kartu tidak punya bagian Sudah dibayar. Ringkasan dashboard tetap 3 kartu (kartu ke-4 "Tagihan bulan ini" dari wireframe 03 tidak dibuat). Id di kartu berawalan `bill-dashboard`, karena halaman Tagihan yang tersembunyi tetap ada di DOM.
- Pengingat tagihan hanya di dalam aplikasi (status Terlambat / jatuh tempo, kartu dashboard), tanpa email atau notifikasi.
- **Pengaturan › Kategori** ([category-settings.tsx](features/categories/components/category-settings.tsx), wireframe 09): kartu kiri Pengaturan. Judul "Kategori" `text-lg` + tombol primary **Tambah kategori** di header (di bawah 360px labelnya "Tambah", karena "Tambah kategori" 184px tidak muat di samping judul di 320px; nama aksesibel tetap "Tambah kategori"), lalu segmented control Pengeluaran / Pemasukan (legend tersembunyi "Tipe kategori"; tab bertahan saat halaman tersembunyi, seperti filter, dan pindah ke tipe kategori yang baru ditambah). Kategori bawaan dan buatan sendiri sama-sama boleh diubah dan dihapus (salinan per user).
  - **Baris kategori**: ikon dalam lingkaran 40px `bg-surface-muted` (pola Baris transaksi), nama `font-medium` (dipotong "…", nama lengkap di `title`), di bawahnya "Bawaan" / "Buatan sendiri" `text-sm fg-muted` (tipe tidak diulang, tab sudah menyebutnya; wireframe menulis "Pengeluaran · bawaan"). Di kanan **dua tombol ikon** pensil dan tempat sampah ("Ubah kategori Makan", "Hapus kategori Makan", juga `title`), 44px di HP, 40px mulai `lg`. Menu "…" di wireframe tidak dibuat: dua tombol langsung tercapai dengan Tab, menu dropdown aksesibel adalah komponen baru. Urutan seperti API: nama (`id-ID`).
  - States: skeleton 6 baris setinggi baris asli (jumlah kategori pengeluaran bawaan user baru); gagal "Kategori gagal dimuat. Periksa koneksi lalu coba lagi." + **Coba lagi**; offline "Kamu sedang offline. Kategori dimuat otomatis saat koneksi kembali."; satu tipe tanpa kategori (hanya akun tanpa kategori sama sekali) "Belum ada kategori pemasukan.". Data datang dari server lewat cache query, jadi muat pertama tanpa request `/api/`.
- **Dialog kategori** ([category-form.tsx](features/categories/components/category-form.tsx)): `Dialog` (bottom sheet di HP). Judul **Tambah kategori** / **Ubah kategori**.
  - **Nama** (1–30 karakter, spasi di tepi dibuang; unik per tipe tanpa membedakan huruf besar/kecil: dobel → "Nama ini sudah dipakai kategori pengeluaran lain" di bawah Nama). **Tipe**: segmented control saat tambah (awalnya tab yang aktif); saat ubah teks tetap "Pengeluaran" + hint "Tipe tidak bisa diubah." (transaksi, budget, dan tagihan kategori itu bergantung pada tipenya).
  - **Ikon** ([category-icon-picker.tsx](features/categories/components/category-icon-picker.tsx)): `fieldset` + legend "Ikon", 20 ikon kurasi sebagai radio native (Tab masuk grup, panah pindah ikon; nama aksesibel = label ikon), 5 per baris di HP, 10 per baris mulai 640px, kotak 44px (40px mulai `lg`). Terpilih: `border-primary bg-primary-soft text-primary` (forced-colors: `Highlight`, seperti chip). Di bawahnya "Dipilih: Rumah". Kategori baru mulai dari ikon pertama; ikon lama di luar daftar tidak memilih radio mana pun dan menulis "Ikon lama tetap dipakai sampai kamu memilih yang lain.".
  - **Batal** · **Simpan kategori**. Tidak optimistic (pola dialog budget): busy sampai server menjawab, lalu dialog tertutup + toast "Kategori ditambahkan" / "Kategori disimpan". Ubah hanya mengirim yang berubah; tanpa perubahan, Simpan menutup dialog. Gagal tanpa toast: field di bawah field-nya, lainnya di atas tombol, jaringan "Kategori gagal disimpan. Periksa koneksi lalu coba lagi." Nama atau ikon baru tampil di Transaksi, Dashboard, Budget, dan Tagihan tanpa muat ulang.
- **Dialog hapus kategori** ([delete-category-dialog.tsx](features/categories/components/delete-category-dialog.tsx)): judul **Hapus kategori ini?**, lalu ikon + nama + "Pengeluaran · Bawaan" dengan garis bawah, lalu pemakaian kategori yang dimuat saat dialog dibuka (skeleton; gagal "Pemakaian kategori gagal dimuat. Periksa koneksi lalu coba lagi." + **Coba lagi**). Empat keadaan:
  - tidak dipakai: "Kategori ini belum dipakai transaksi atau tagihan." → **Batal** · **Hapus** (`danger`);
  - dipakai: "Dipakai 40 transaksi dan 1 tagihan." (bagian nol tidak disebut) + `Select` **Pindahkan ke** (kategori lain bertipe sama, tanpa pilihan awal, wajib: kosong → "Pilih kategori pengganti" + fokus ke select) + "Transaksi dan tagihannya dipindah ke kategori itu. Tindakan ini tidak bisa diurungkan." → **Batal** · **Pindahkan dan hapus**;
  - punya budget (bersama salah satu di atas): "Budget Rp1.500.000 untuk kategori ini ikut dihapus.";
  - satu-satunya kategori tipenya: "Ini satu-satunya kategori pengeluaran. Tambah kategori pengeluaran lain dulu sebelum menghapusnya." → hanya **Oke** (bukan "Tutup", supaya tidak sama dengan tombol silang). Tombol Hapus di baris tetap aktif untuk kategori ini, karena tombol nonaktif tidak bisa menjelaskan alasannya.
  - Hapus busy sampai server menjawab → dialog tertutup + toast **tanpa Urungkan** "Kategori dihapus" atau "Kategori dihapus. 40 transaksi dan 1 tagihan dipindah ke Makan." (pemindahan tidak bisa dikembalikan dengan rapi; toast ini menggantikan toast Urungkan yang masih terbuka, yang mungkin masih membawa kategori ini). Fokus pindah ke tombol Ubah baris di tempatnya (yang terakhir: baris sebelumnya). Penolakan server (kategori kini dipakai, atau kini satu-satunya) tampil di dialog, dialog tetap terbuka dan pemakaian dimuat ulang.
- **Navigasi**: item aktif selalu memakai `aria-current="page"`.
  - Sidebar desktop: `bg-surface border-r border-border`. Isinya logo, 5 item, lalu profil + **"Keluar akun"** di bawah. Item tidak aktif `fg-muted` weight 400. Item aktif `bg-primary-soft text-primary font-medium`, stroke ikon 2.25, dan bar 3px `bg-primary` di sisi kiri. Latar `primary-soft` saja tidak cukup (1.09:1 terhadap latar).
  - Header mobile (56px): logo di kiri, ikon Pengaturan berlabel "Pengaturan" di kanan, karena Pengaturan tidak ada di bottom nav.
  - Bottom nav mobile: 4 item + FAB tengah `bg-primary` 56px. Lucide hanya punya ikon garis, jadi item aktif ditandai dengan ikon dan label `text-primary`, stroke ikon 2.25 (normal 1.75), label `font-medium`, dan bar 3px `bg-primary rounded-full` di atas ikon. Penandanya tidak hanya warna.
- **Banner demo**: `bg-primary-soft`, ikon info, teks `text-sm`, aksi "Daftar" (quiet `primary`).
- **Dialog / bottom sheet**: judul `text-xl` 600, tombol tutup berlabel "Tutup", fokus terkunci di dalam, Esc menutup, fokus kembali ke pemicu. Tombol: batal (secondary) di kiri primary (desktop). Di mobile, primary penuh di atas dan batal di bawahnya.
- **Tabel transaksi (desktop)**: header `text-sm text-fg-muted`, kolom sortable (Tanggal, Nominal) memakai `<button>` dengan ikon arah, dan `aria-sort` hanya ada di kolom yang sedang mengurutkan. Klik kolom aktif membalik urutan, dan kolom lain mulai dari terbaru/terbesar. Baris 56px, nominal rata kanan; kolom Nominal `w-52` (208px), cukup untuk nominal terbesar Rp1.000.000.000.000 tanpa terpotong. Di bawah `xl` (1024–1279px) kolom Kategori disembunyikan dan nama kategori tampil `text-sm text-fg-muted` di bawah catatan (hanya bila ada catatan), supaya kolom Catatan tetap lebar (±206px di 1024px, bukan 46px). Mulai 1280px Kategori punya kolom sendiri. Di bawah tabel: "Menampilkan 21–40 dari 42 transaksi" dan pagination ([components/ui/pagination.tsx](components/ui/pagination.tsx)): ‹ 1 … 4 5 6 … 9 ›, selalu 7 item, halaman aktif `bg-primary` + `aria-current="page"`.
- **Daftar transaksi (HP)**: saat diurutkan menurut tanggal, grup per hari (judul "Hari ini · Min, 15 Nov"). Saat diurutkan menurut nominal, satu tanggal bisa muncul di beberapa tempat, sehingga judul hari akan berulang. Karena itu list menjadi satu daftar tanpa judul (`aria-label="Daftar transaksi"`, sama dengan tabel desktop), dan tanggal pindah ke depan keterangan baris (lihat Baris transaksi). Di bawahnya: "Menampilkan 40 dari 42 transaksi", lalu tombol **Muat lebih banyak** (secondary, lebar penuh) sampai semua termuat.
- **Kartu ringkasan transaksi**: Pemasukan (N transaksi), Pengeluaran (N transaksi), dan Saldo (keterangan periode: "Semua waktu", "November 2026", "1–15 Nov 2026") untuk filter yang aktif. HP hanya menampilkan dua kartu pertama. Ukuran nominal mengikuti jumlah digit nominal terpanjang (Pemasukan atau Pengeluaran; Saldo tidak pernah lebih panjang), dan **semua kartu memakai ukuran yang sama**, supaya angka yang berdampingan sejajar. Tingkatnya diukur di browser ([summary-layout.ts](features/transactions/summary-layout.ts)):
  - Di bawah 360px kartu bertumpuk 1 kolom, nominal `text-xl` (muat sampai 15 digit di 320px).
  - 360–1023px, 2 kolom: ≤7 digit `text-xl`, 8 digit `text-lg`, 9 digit `text-base`. Mulai 10 digit (Rp1 miliar) kartu bertumpuk 1 kolom dengan `text-xl`. Nominal tidak pernah lebih kecil dari `text-base`, supaya tetap lebih besar dari labelnya.
  - Desktop (3 kolom, diukur di 1024px dengan Saldo negatif): ≤8 digit `text-2xl`, 9–10 `text-xl`, 11–12 `text-lg`, 13–14 `text-base`, ≥15 `text-sm`.
  - Baris nominal tingginya tetap (28px HP, 32px desktop) di semua ukuran, dan skeleton setinggi kartu yang termuat, jadi layout tidak bergeser saat data datang. Pengecualian: nominal ≥10 digit di HP mengubah 2 kolom menjadi 1 kolom setelah data datang.
- **Kartu ringkasan dashboard** (bulan ini, [month-summary.tsx](features/dashboard/components/month-summary.tsx)): di HP satu kartu saldo `bg-surface-muted` ("Saldo bulan ini" dengan nominal besar, di bawahnya Pemasukan dan Pengeluaran), mulai `lg` tiga kartu Saldo · Pemasukan · Pengeluaran. Satu struktur DOM untuk semua lebar, sehingga HTML dari server cocok di semua lebar dan urutan baca sama. Keterangan: Saldo "pemasukan − pengeluaran" (desktop saja; di HP labelnya sudah menyebut bulan ini), Pemasukan "N transaksi" atau **"Belum ada pemasukan"** bila belum ada (tanpa "bulan ini": versi panjang turun 2 baris di 360–1099px dan membuat kartu 20px lebih tinggi daripada skeleton-nya; yang pendek muat 1 baris kecuali di 360–389px), Pengeluaran "N transaksi".
  - Pemasukan dan Pengeluaran memakai tingkat Kartu ringkasan transaksi (kolomnya di dalam kartu saldo lebih lebar daripada dua kartu terpisah: 137px vs 122px di 360px).
  - Saldo HP punya tingkat sendiri dari jumlah digit nominal terpanjang ([balance-size.ts](features/dashboard/balance-size.ts)), diukur dengan Saldo negatif: ≤9 digit `text-3xl`; 10–11 `text-2xl`, mulai 360px `text-3xl`; 12 `text-2xl`; 13–15 `text-xl`, mulai 360px `text-2xl`. Mulai `lg` Saldo mengikuti ukuran kartu lain. Baris nominal Saldo HP setinggi 36px.
- **Transaksi terbaru (dashboard)** ([recent-transactions.tsx](features/dashboard/components/recent-transactions.tsx)): kartu dengan judul `text-xl` + "Lihat semua" (quiet primary `sm`) ke Transaksi, lalu 5 baris transaksi terbaru (Baris transaksi, tanggal di depan: "21 Nov · Makan"). Di HP baris membuka halaman ubah; di desktop membuka dialog ubah di atas dashboard (Ctrl/⌘-klik tetap membuka tab baru). Kosong, gagal, dan offline tampil di dalam kartu tanpa bingkai kedua (`EmptyState`/`ErrorState` `bare`).
- **Grid bawah dashboard** (transaksi terbaru, lalu budget dan tagihan): 1 kolom di HP, 2 kolom mulai 1024px, 3 kolom mulai 1440px (wireframe 03). Di 1280px tiga kolom membuat kartu 315px, terlalu sempit untuk judul + "Lihat semua" dalam satu baris (diukur).
- **Toast**: kiri bawah area konten (desktop: di kanan sidebar, supaya toast yang menetap tidak menutupi "Keluar"; halaman tanpa sidebar 24px dari tepi) atau atas bottom nav (mobile), `bg-fg text-canvas`, `role="status"`. Toast tanpa aksi hilang setelah 4 detik (jeda saat di-hover atau difokus). Toast dengan aksi ("Urungkan", "Coba lagi") **tidak hilang sendiri**: tetap tampil sampai ditutup, aksinya dipakai, atau diganti toast lain, karena dari keyboard atau pembaca layar aksinya bisa butuh lebih dari 4 detik untuk dicapai (WCAG 2.2.1); keluar akun dan masuk demo menutupnya. Selama toast tampil, halaman menyisakan ruang setinggi toast di bawah (`--toast-space`, `app/globals.css`), supaya elemen yang difokus dan kontrol terakhir halaman tidak tertutup toast (WCAG 2.4.11). Untuk hapus disediakan aksi **"Urungkan"** dengan gaya `text-canvas font-medium underline` dan target sentuh minimal 24px. Jangan pakai `text-primary` di toast (hanya 2.85:1 di light, 1.81:1 di dark); karena itu juga ring fokus di dalam toast memakai `--canvas`, bukan primary (`[data-toast] :focus-visible`, 16.49:1 / 15.70:1). **F8** memindahkan fokus dari mana saja ke aksi toast (atau ke Tutup bila tanpa aksi), **Esc** di dalam toast menutupnya; keduanya mengembalikan fokus ke tempat semula. Toast ada di akhir halaman, jadi tanpa F8 Urungkan bisa butuh puluhan Tab (45 dari daftar transaksi). Toast dengan aksi menampilkan petunjuk `F8` kecil (`kbd`, border tipis) mulai `lg`; tombol tujuannya membawa `aria-keyshortcuts="F8"` dan area toast berlabel "Notifikasi (F8)".

## States

Setiap layar yang memuat data harus punya state ini. Pakai komponen di atas, jangan membuat gaya baru.

| State | Pola | Contoh copy |
|---|---|---|
| Pertama kali (user baru) | Ilustrasi ikon kecil, satu kalimat tujuan, satu tombol primary | "Belum ada transaksi. Catat pengeluaran pertamamu supaya dashboard mulai terisi." + **Tambah transaksi** |
| Kosong karena filter/cari | Sebut filternya, tawarkan reset | "Tidak ada transaksi untuk "kopi" di November." + **Hapus filter** |
| Loading | Skeleton berbentuk konten (`bg-surface-muted`, pulse halus, mati jika reduced motion). Layout tidak bergeser. | |
| Error muat | Kotak di area yang gagal saja, bukan seluruh layar | "Transaksi gagal dimuat. Periksa koneksi lalu coba lagi." + **Coba lagi** |
| Validasi | Saat keluar field atau submit, pesan di bawah field | "Nominal harus lebih dari 0." |
| Busy | Tombol disabled + spinner, tidak bisa dikirim dua kali | |
| Sukses | Toast singkat, nama aksi sama dengan tombolnya | "Transaksi disimpan", "Budget disimpan", "Tagihan ditandai dibayar. Transaksi dibuat." |
| Hapus | Dialog konfirmasi + toast dengan Urungkan. Dialog berisi pratinjau baris dan apa yang berubah; jangan menulis "tidak bisa dikembalikan", karena Urungkan ada | "Hapus transaksi ini?" · "Saldo dan budget Makan bulan ini akan dihitung ulang." → "Transaksi dihapus" · **Urungkan**. Pengecualian: hapus kategori memindahkan transaksinya, jadi tanpa Urungkan, dan dialog kategori yang dipakai menulis "Tindakan ini tidak bisa diurungkan." |
| Konten ekstrem | Judul panjang di-truncate (teks lengkap di `title`/detail). Nominal tidak dipotong (kolom nominal `whitespace-nowrap`). Di kartu ringkasan, ukuran huruf dan jumlah kolom mengikuti panjang angka (terbukti muat sampai 15 digit, Rp999 triliun, di 320/360/390/1024px) | |

## Aksesibilitas

Target WCAG 2.2 AA.
- Kontras: teks ≥4.5:1, teks besar dan batas komponen ≥3:1. Semua token di atas sudah lolos di kedua mode.
- Target sentuh minimal 24×24px.
- **Aksi utama di mobile** (FAB, item bottom nav, tombol submit form, tombol di dialog/sheet) minimal 44px. Aksi per baris (Bayar, chip, pagination) memakai ukuran `sm` 32px, yang tetap di atas minimum 24px.
- Fokus selalu terlihat (global `:focus-visible`; di atas latar gelap/terang yang dibalik, seperti toast, ring memakai warna teks bidang itu). Urutan tab mengikuti urutan visual.
- Tombol pintas: hanya **F8** (ke toast) dan **Esc** (tutup dialog atau toast yang berisi fokus). Tidak ada pintasan tombol karakter (WCAG 2.1.4). Pintasan baru diberi `aria-keyshortcuts` di elemen tujuannya.
- `prefers-reduced-motion` mematikan animasi dan transisi (global).
- **Kontras tinggi (`forced-colors`, Windows High Contrast):** browser mengganti semua latar dengan warna halaman (`Canvas`), jadi elemen yang hanya dibentuk latar perlu varian `forced-colors:`. Bidang berisi tanpa border (tombol `primary`/`danger`, tombol "+", dialog, toast, track meter) mendapat border 1px; isi meter `CanvasText`; bar nav aktif `Highlight`; pilihan yang terpilih (chip, segmented control, halaman aktif paginasi) latar `Highlight` + teks `HighlightText` dengan `forced-color-adjust: none` (tanpa itu browser menggambar latar halaman di belakang teksnya), dan ring fokusnya `Highlight` seperti ring lain di mode ini; swatch grafik `forced-color-adjust: none` supaya sewarna batang (fill SVG tidak diganti browser). Elemen baru yang hanya dibentuk latar ikut aturan ini.
- Status tidak hanya warna (ikon + teks). Grafik punya alternatif tabel.
- Bahasa halaman `lang="id"`.

## Ikon dan gambar

- Satu set ikon: **Lucide** (`lucide-react`, dipasang saat membangun komponen pertama). Stroke 1.75, ukuran 16/20/24. Tidak memakai emoji sebagai ikon.
- Ikon kategori: user memilih dari daftar kurasi 20 ikon Lucide ([schemas/category-icons.ts](schemas/category-icons.ts), urutan picker): Makan (`utensils`), Transport (`bus`), Tagihan (`receipt`), Hiburan (`clapperboard`), Belanja (`shopping-bag`), Kesehatan (`heart-pulse`), Dompet (`wallet`), Laptop (`laptop`), Koin (`coins`), Kopi (`coffee`), Rumah (`house`), Mobil (`car`), Bensin (`fuel`), Hadiah (`gift`), Pendidikan (`graduation-cap`), Liburan (`plane`), Hewan peliharaan (`paw-print`), Olahraga (`dumbbell`), Ponsel (`smartphone`), Tabungan (`piggy-bank`). Nama ikon yang tidak dikenal tampil sebagai `Tag`. **Skema `categories` punya kolom `icon`, tanpa kolom warna.**
- Landing dan login memakai **screenshot asli aplikasi** (dashboard dengan data demo) dalam bingkai `rounded-2xl border`, bukan ilustrasi stok.
- Logo: wordmark "Kleingeld" Geist 600 + simbol sederhana (dibuat terpisah).

## Copy

- Menyapa dengan "kamu", sentence case, kata kerja aktif, tanpa basa-basi.
- Satu aksi, satu nama, dari tombol sampai toast ("Tandai dibayar" → "Tagihan ditandai dibayar").
- Error menjelaskan apa yang terjadi dan apa yang bisa dilakukan, tanpa minta maaf dan tanpa kode error.
- Istilah tetap: **Dashboard** (bukan Beranda), **Pemasukan / Pengeluaran** (bukan Masuk/Keluar), **Keluar akun** untuk logout, **Saldo** untuk pemasukan − pengeluaran.

## Dark mode

- Pilihan user: Terang, Gelap, Sistem (di Pengaturan). Atribut `data-theme="light|dark"` di `<html>`. Tanpa atribut, mode mengikuti OS.
- Token dark didefinisikan ulang dengan nilai yang dipilih sendiri, bukan inversi otomatis. Varian Tailwind `dark:` sudah mengikuti kedua cara (atribut dan OS), tapi **utamakan token**, karena token sudah otomatis berganti.
- Pilihan disimpan di `localStorage` (kunci `theme`, nilai `light`/`dark`; Sistem = tanpa nilai), bukan cookie, supaya halaman tetap bisa di-prerender statis. Script kecil di `<head>` ([lib/theme.ts](lib/theme.ts)) memasang `data-theme` sebelum halaman digambar, jadi tidak ada kedipan. Di React, `ThemeProvider` + `useTheme()` ([components/theme/](components/theme/)) membaca nilai yang sama dan ikut berubah saat tab lain mengganti tema.

## Keputusan terbuka

- Simbol logo.
