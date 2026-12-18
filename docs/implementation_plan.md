# Implementation Plan — ArenaBook Backend (Phase-Gated)

Dokumen ini membagi pengembangan backend **Express.js + MySQL (`mysql2/promise`)** ke dalam fase bertahap. Setiap fase memiliki gerbang persetujuan (**Phase Gate**): agen wajib berhenti, merangkum hasil dan verifikasi, lalu menunggu konfirmasi pengguna sebelum memulai fase berikutnya.

---

## 1. Struktur Arsitektur Folder Backend

Backend direncanakan berada di folder `backend/` (terpisah bersih dari root frontend React+Vite agar mudah dikelola):

```text
backend/
├── package.json
├── .env.example
├── .gitignore
└── src/
    ├── server.js                 # Entry point HTTP server & graceful shutdown
    ├── app.js                    # Konfigurasi Express, middleware global, routing v1
    ├── config/
    │   ├── env.js                # Validasi & export environment variables
    │   └── database.js           # Pool koneksi mysql2/promise
    ├── middleware/
    │   ├── authMiddleware.js     # Verifikasi JWT (authenticateToken) & RBAC (requireAdmin)
    │   ├── errorHandler.js       # Global error handler & 404 notFoundHandler
    │   └── validateRequest.js    # Helper validasi payload dasar
    ├── repositories/
    │   ├── userRepository.js     # Query SQL tabel users
    │   ├── courtRepository.js    # Query SQL tabel courts & time_slots
    │   ├── bookingRepository.js  # Query SQL tabel bookings & payment_methods
    │   └── reportRepository.js   # Query SQL agregasi laporan & ekspor
    ├── services/
    │   ├── authService.js        # Logika register (force Pelanggan), login, hash, JWT
    │   ├── courtService.js       # Logika katalog, jadwal slot, & kelola lapangan
    │   ├── bookingService.js     # Transaksi booking, collision detection, simulasi bayar, e-tiket
    │   └── reportService.js      # Kalkulasi omzet ketat ('Berhasil') & format CSV
    ├── controllers/
    │   ├── healthController.js   # Handler GET /api/v1/health
    │   ├── authController.js     # Handler /api/v1/auth/*
    │   ├── courtController.js    # Handler /api/v1/courts, /schedules, /payment-methods
    │   ├── bookingController.js  # Handler /api/v1/bookings/*
    │   └── adminController.js    # Handler /api/v1/admin/*
    ├── routes/
    │   ├── index.js              # Agregator router /api/v1
    │   ├── healthRoutes.js
    │   ├── authRoutes.js
    │   ├── courtRoutes.js
    │   ├── bookingRoutes.js
    │   └── adminRoutes.js
    ├── database/
    │   └── seedPasswords.js      # Skrip bantu hashing password akun seed demoData.sql
    └── utils/
        ├── apiResponse.js        # Standard envelope { success, message, data, meta }
        ├── appError.js           # Custom operational error class dengan statusCode
        └── phoneNormalizer.js    # Normalisasi nomor WhatsApp (08xx / +62xx)
```

---

## 2. Tahapan Implementasi (Phase-Gated)

### Phase 0 — Source of Truth & Database Schema Approval *(Fase Saat Ini)*
- **Target:** Menyelesaikan `sot_backend/database/demoData.sql`, `sot_backend/docs/prd.md`, `sot_backend/docs/implementation_plan.md`, `sot_backend/docs/API_SPECH.md`, `sot_backend/agent.md`, dan `EXECUTION_PROMPT_BACKEND_PHASE_1.md`.
- **Gate:** Tidak ada kode backend (`backend/src/*.js` / `backend/package.json`) yang ditulis sebelum Phase 0 disetujui oleh pemilik proyek.

### Phase 1 — Project Foundation, DB Pool & Health Check
- **Target:**
  - Inisialisasi `backend/package.json` (`express`, `mysql2`, `dotenv`, `cors`, `bcryptjs`, `jsonwebtoken`).
  - Setup `src/config/env.js` & `src/config/database.js` (`mysql2/promise` pool).
  - Setup `src/utils/apiResponse.js`, `src/utils/appError.js`, dan `src/middleware/errorHandler.js`.
  - Setup `src/app.js`, `src/server.js`, dan endpoint `GET /api/v1/health` (menguji koneksi `SELECT 1` ke MySQL).
  - Menyediakan `.env.example` dan panduan impor `sot_backend/database/demoData.sql`.
- **Verifikasi:** Server berjalan, `GET /api/v1/health` mengembalikan HTTP `200` dengan `status: "ok"` dan `database: "connected"`.
- **Gate:** Berhenti dan tunggu konfirmasi user sebelum Phase 2.

### Phase 2 — Autentikasi, RBAC & Profil Pengguna
- **Target:**
  - Implementasi `phoneNormalizer.js`, `userRepository.js`, `authService.js`, `authController.js`, `authRoutes.js`.
  - Implementasi `authMiddleware.js` (`authenticateToken`, `optionalAuth`, `requireAdmin`).
  - Endpoint: `POST /api/v1/auth/register` (otomatis `user_role = 'Pelanggan'`), `POST /api/v1/auth/login` (email atau WhatsApp), `GET /api/v1/auth/me`.
  - Skrip bantu `seedPasswords.js` agar akun bawaan `demoData.sql` memiliki hash `bcryptjs` valid.
- **Verifikasi:** Uji register sukses (`Pelanggan` only), uji tolak email/WA duplikat (`409`), uji login email & nomor WA (`08xx` / `+62xx`), uji `GET /api/v1/auth/me` (`200` dengan token, `401` tanpa token).
- **Gate:** Berhenti dan tunggu konfirmasi user sebelum Phase 3.

### Phase 3 — Katalog Lapangan, Slot Jadwal & Metode Pembayaran
- **Target:**
  - Implementasi `courtRepository.js`, `courtService.js`, `courtController.js`, `courtRoutes.js`.
  - Endpoint publik: `GET /api/v1/courts`, `GET /api/v1/courts/:id`, `GET /api/v1/schedules`, `GET /api/v1/payment-methods`.
  - Endpoint admin lapangan: `PATCH /api/v1/admin/courts/:id/price`, `PATCH /api/v1/admin/courts/:id/status`.
  - Logika auto-expire booking `Menunggu Pembayaran` yang melewati batas waktu `expires_at` sebelum membaca jadwal.
- **Verifikasi:** Uji filter lapangan, validasi tanggal lampau & maks. 30 hari pada `/schedules`, uji efek perubahan status `Pemeliharaan` dan tarif ke jadwal, serta uji `403 Forbidden` jika Pelanggan mengakses endpoint admin lapangan.
- **Gate:** Berhenti dan tunggu konfirmasi user sebelum Phase 4.

### Phase 4 — Core Booking Engine, Simulasi Pembayaran & E-Tiket
- **Target:**
  - Implementasi `bookingRepository.js`, `bookingService.js`, `bookingController.js`, `bookingRoutes.js`.
  - Transaksi SQL (`BEGIN`, `SELECT ... FOR UPDATE`, `COMMIT`, `ROLLBACK`) untuk `POST /api/v1/bookings` dengan *collision detection* multi-jam (`duration_hours`).
  - Endpoint: `POST /api/v1/bookings`, `GET /api/v1/bookings`, `GET /api/v1/bookings/:id`, `PATCH /api/v1/bookings/:id/cancel`, `POST /api/v1/bookings/:id/simulate-payment`, `GET /api/v1/bookings/:id/ticket`.
- **Verifikasi:** Uji booking sukses (`AB-YYYYMMDD-XXX`), uji booking bentrok ditolak (`409 Conflict`), uji kalkulasi total selalu berasal dari database (`hourly_rate * duration_hours`), uji simulasi bayar sukses/gagal, uji E-Tiket ditolak jika belum `Terkonfirmasi`, dan uji isolasi data riwayat antar-pelanggan.
- **Gate:** Berhenti dan tunggu konfirmasi user sebelum Phase 5.

### Phase 5 — Dashboard Admin, Manajemen Pengguna & Laporan Keuangan
- **Target:**
  - Implementasi `reportRepository.js`, `reportService.js`, `adminController.js`, `adminRoutes.js`.
  - Endpoint admin: `PATCH /api/v1/admin/bookings/:id/cashier-confirm`, `GET /api/v1/admin/users`, `POST /api/v1/admin/users`, `PATCH /api/v1/admin/users/:id/role`, `DELETE /api/v1/admin/users/:id`, `GET /api/v1/admin/reports`, `GET /api/v1/admin/reports/export`.
- **Verifikasi:** Uji konfirmasi kasir, uji CRUD pengguna admin, uji perhitungan laporan hanya menjumlahkan `payment_status = 'Berhasil'`, dan uji unduhan CSV ber-encoding UTF-8 BOM.
- **Gate:** Berhenti dan tunggu konfirmasi user sebelum Phase 6.

### Phase 6 — Final Verification & Documentation Sync
- **Target:** Pengujian menyeluruh seluruh endpoint `/api/v1/*`, pengecekan konsistensi dengan `API_SPECH.md` dan `demoData.sql`, serta penyiapan panduan menjalankan backend + integrasi opsional ke frontend.
- **Gate:** Persetujuan akhir proyek backend.
