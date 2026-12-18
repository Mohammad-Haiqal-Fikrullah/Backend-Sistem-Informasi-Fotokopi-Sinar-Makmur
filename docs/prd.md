# Product Requirements Document (PRD) — ArenaBook Backend API

## 1. Product Vision
Membangun layanan backend REST API berbasis **Express.js** dan **MySQL (`mysql2/promise`)** untuk mendukung sistem informasi pemesanan lapangan olahraga **ArenaBook** pada satu venue pengelola (**Arena Panggulaan**). Backend menggantikan penyimpanan sementara di browser (`localStorage` / in-memory React state) dengan persistensi basis data relasional, transaksi SQL yang aman dari *race condition* jadwal bentrok, autentikasi JWT, serta pemisahan hak akses tegas antara **Pelanggan** dan **Admin**.

---

## 2. Problem Statement
Pada versi prototipe front-end:
1. Data pemesanan baru, tarif lapangan, dan status pemeliharaan hanya tersimpan sementara di memori React atau `localStorage` browser perangkat lokal.
2. Pemeriksaan bentrok jadwal antar-pengguna tidak tersinkronisasi lintas perangkat secara terpusat.
3. Pembagian hak akses (`Pelanggan` vs `Admin`) masih dijalankan di sisi klien sehingga belum memiliki validasi otorisasi server-side.
4. Laporan pendapatan dan riwayat transaksi belum bersumber dari basis data terpusat.

---

## 3. Goals & Non-Goals

### Goals
- Menyediakan REST API modular (`/api/v1/*`) dengan **Express.js** dan **MySQL (`mysql2/promise`) tanpa ORM**.
- Memastikan validasi bentrok jadwal (*collision detection*) dan kalkulasi total biaya (`hourly_rate * duration_hours`) dilakukan secara otoritatif di server dalam transaksi SQL.
- Menjaga aturan keamanan RBAC: registrasi umum selalu menghasilkan role `Pelanggan`, dan rute admin hanya dapat diakses oleh `Admin`.
- Menyediakan simulasi pembayaran dan konfirmasi kasir yang konsisten dengan frontend, dengan penandaan eksplisit bahwa pembayaran masih simulasi.
- Menyediakan rekap laporan keuangan (hanya menghitung transaksi `payment_status = 'Berhasil'`) beserta ekspor CSV.

### Non-Goals (Di Luar Ruang Lingkup Tahap Ini)
- Tidak mengubah konsep menjadi marketplace multi-venue; sistem tetap melayani **1 venue tunggal (Arena Panggulaan)**.
- Tidak mengintegrasikan payment gateway komersial riil (Midtrans/Xendit) beserta secret API key dan verifikasi webhook produksi sebelum ada persetujuan eksplisit tahap integrasi pembayaran nyata.
- Tidak mengirim notifikasi WhatsApp/Email SMTP sungguhan.
- Tidak menggunakan ORM (Prisma, Sequelize, TypeORM, Knex).

---

## 4. Target Consumer / Actor & Hak Akses

| Aktor | Peran (`user_role`) | Kemampuan Utama |
|---|---|---|
| **Tamu (Public)** | Belum login | Melihat kesehatan sistem, daftar lapangan, detail lapangan, metode pembayaran, dan ketersediaan slot jadwal. |
| **Pelanggan** | `Pelanggan` | Registrasi mandiri (otomatis `Pelanggan`), login, melihat profil, membuat pemesanan, simulasi pembayaran, membatalkan pemesanan miliknya yang berstatus `Menunggu Pembayaran`, melihat riwayat & E-Tiket miliknya sendiri. |
| **Admin / Pengelola** | `Admin` | Semua akses Pelanggan + mengelola tarif dan status pemeliharaan lapangan, melihat semua pemesanan, melakukan konfirmasi pembayaran kasir tunai, membatalkan pemesanan aktif, melihat laporan transaksi + ekspor CSV, serta mengelola akun pengguna (tambah Admin, ubah role, nonaktifkan/hapus akun). |

---

## 5. Database Schema Overview
Mengacu sepenuhnya pada [sot_backend/database/demoData.sql](../database/demoData.sql) untuk **MySQL 8+**:

| Tabel | Fungsi Utama | Relasi Kunci |
|---|---|---|
| `users` | Menyimpan akun Pelanggan & Admin (`id`, `full_name`, `email`, `phone_number`, `user_role`, `password_hash`, `initials`, `badge_label`, `is_active`). | Direferensikan oleh `bookings.user_id`. |
| `courts` | Data master 2 lapangan (`FUT-01` Ben Stadium, `BDM-01` Lapangan Bulu Tangkis Panggulaan), tarif (`hourly_rate`), dan status (`Tersedia` / `Pemeliharaan`). | Direferensikan oleh `bookings.court_id`. |
| `time_slots` | Daftar slot waktu operasional harian (`08:00` s.d. `21:00`). | Acuan validasi slot pemesanan. |
| `payment_methods` | Daftar metode pembayaran (`QRIS`, `BCA Virtual Account`, `Mandiri Virtual Account`, `GoPay / E-Wallet`, `Tunai (Kasir)`). | Direferensikan oleh `bookings.payment_method_id`. |
| `bookings` | Transaksi reservasi (`AB-YYYYMMDD-XXX`), tanggal, jam mulai, durasi, snapshot tarif & lapangan, total biaya, `payment_status`, dan `booking_status`. | FK ke `users`, `courts`, dan `payment_methods`. |
| `venue_configs` | Konfigurasi operasional tunggal Arena Panggulaan (`venue_name`, `venue_whatsapp`, `booking_max_days_ahead`, `payment_expiry_minutes`, `simulation_mode`). | Tabel standalone key-value. |

---

## 6. Functional Requirements

- **FR-01 — Health Check & Konfigurasi Dasar:** Menyediakan `GET /api/v1/health` untuk memverifikasi status server Express dan konektivitas pool MySQL.
- **FR-02 — Registrasi Pelanggan:** Endpoint `POST /api/v1/auth/register` memvalidasi nama, email, nomor WhatsApp (`08xx`/`+62xx` dinormalisasi), dan kata sandi (min. 8 karakter), mengecek duplikasi email/telepon, meng-hash kata sandi (`bcryptjs`), serta **selalu memaksa `user_role = 'Pelanggan'`**.
- **FR-03 — Login & Profil Akun:** Endpoint `POST /api/v1/auth/login` mendukung login dengan email atau nomor WhatsApp yang dinormalisasi dan mengembalikan JWT Bearer token. `GET /api/v1/auth/me` mengembalikan profil pengguna terautentikasi.
- **FR-04 — Katalog & Detail Lapangan:** `GET /api/v1/courts` (dengan filter opsional `sport_type`) dan `GET /api/v1/courts/:id` mengembalikan data lapangan beserta `facilities_json` dan `rules_json`.
- **FR-05 — Jadwal & Ketersediaan Slot:** `GET /api/v1/schedules` menerima `booking_date` (tidak boleh tanggal lampau untuk pemesanan, maks. 30 hari ke depan sesuai `venue_configs`), mengembalikan slot `08:00–21:00` per lapangan dengan status `Tersedia`, `Terisi` (oleh booking berstatus `Terkonfirmasi` atau `Menunggu Pembayaran` yang belum kedaluwarsa), `Lewat`, atau `Pemeliharaan`.
- **FR-06 — Pemesanan Online & Pencegahan Bentrok:** `POST /api/v1/bookings` berjalan di dalam **transaksi SQL (`FOR UPDATE`)**, mengecek status lapangan bukan `Pemeliharaan`, mengecek durasi tidak melewati jam tutup (`22:00`), mengecek bentrok rentang `duration_hours` terhadap booking aktif, menghitung `total_amount = hourly_rate * duration_hours` di server, menghasilkan ID `AB-YYYYMMDD-XXX`, dan menetapkan status awal `Menunggu Pembayaran` / `Tertunda`.
- **FR-07 — Simulasi Pembayaran & Konfirmasi Kasir:** `POST /api/v1/bookings/:id/simulate-payment` memproses aksi simulasi `success` (`Terkonfirmasi` / `Berhasil`) atau `failure` (`Dibatalkan` / `Gagal`), dan menandai respons secara eksplisit sebagai simulasi. `PATCH /api/v1/admin/bookings/:id/cashier-confirm` memungkinkan Admin mengonfirmasi pembayaran tunai kasir.
- **FR-08 — Riwayat, Pembatalan, & E-Tiket:** `GET /api/v1/bookings` membatasi Pelanggan hanya pada pemesanan miliknya (`user_id`), sedangkan Admin melihat seluruh data. Pelanggan hanya boleh membatalkan booking miliknya yang berstatus `Menunggu Pembayaran`. `GET /api/v1/bookings/:id/ticket` hanya menerbitkan data E-Tiket jika `booking_status = 'Terkonfirmasi'` dan `payment_status = 'Berhasil'`.
- **FR-09 — Manajemen Lapangan & Pengguna (Admin):** Admin dapat memperbarui tarif (`hourly_rate > 0`), mengubah status lapangan (`Tersedia` / `Pemeliharaan`), menambah akun Admin baru, mengubah role pengguna, dan menghapus/menonaktifkan akun.
- **FR-10 — Laporan Transaksi & Ekspor CSV (Admin):** `GET /api/v1/admin/reports` mendukung filter `date_from`, `date_to`, `sport_type`, dan `booking_status`. Total pendapatan hanya menjumlahkan baris dengan `payment_status = 'Berhasil'`. `GET /api/v1/admin/reports/export` mengunduh laporan dalam format CSV (UTF-8 BOM).

---

## 7. Non-Functional Requirements
1. **Keamanan SQL:** Seluruh query ke MySQL wajib menggunakan *parameterized query* (`pool.execute` / `connection.execute` dengan placeholder `?`). Dilarang keras melakukan konkatenasi string pada query SQL.
2. **Integritas Transaksi:** Pembuatan booking (`POST /api/v1/bookings`) dan perubahan status pembayaran wajib memakai transaksi SQL (`beginTransaction`, `commit`, `rollback`) dengan penguncian baris (`SELECT ... FOR UPDATE`) pada record lapangan atau jadwal terkait.
3. **Autentikasi & Otorisasi:** Kata sandi wajib di-hash dengan `bcryptjs` (salt rounds ≥ 10). Token JWT diverifikasi melalui middleware `authenticateToken`, dan endpoint admin dilindungi oleh `requireAdmin` (mengembalikan `403 Forbidden` jika `user_role !== 'Admin'`).
4. **Standar Respons API:** Seluruh endpoint wajib mengembalikan JSON berstruktur seragam `{ success, message, data, meta }` dengan kode status HTTP semantik.
5. **Penanganan Error Terpusat:** Middleware `errorHandler` menangkap error validasi, duplikasi data (`ER_DUP_ENTRY`), dan error tak terduga tanpa membocorkan stack trace sensitif di mode produksi.
6. **Kejelasan Kode:** Struktur modular (`config`, `middleware`, `repositories`, `services`, `controllers`, `routes`, `utils`), mudah dipahami mahasiswa, dan dilengkapi komentar ringkas berbahasa Indonesia pada logika inti.
