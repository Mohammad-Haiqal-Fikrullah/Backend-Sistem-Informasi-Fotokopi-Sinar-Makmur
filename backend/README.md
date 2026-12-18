# ArenaBook Backend REST API

Layanan backend resmi untuk sistem informasi booking lapangan olahraga **ArenaBook (Arena Panggulaan)** menggunakan **Node.js + Express.js + MySQL 8+ (`mysql2/promise`)** tanpa ORM.

## Prasyarat

- Node.js 18+ (teruji pada Node.js `v24.15.0`)
- MySQL 8.0+ (lokal, XAMPP, Laragon, atau Docker)

## Cara Menjalankan Lokal

1. **Masuk ke folder `backend/` dan pasang dependensi:**
   ```bash
   cd backend
   npm install
   ```

2. **Impor skema & data awal ke MySQL 8+:**
   Jalankan file [demoData.sql](../database/demoData.sql) pada server MySQL Anda:
   ```bash
   mysql -u root -p < ../database/demoData.sql
   ```
   Perintah ini membuat database `arenabook_db` beserta tabel `users`, `courts`, `time_slots`, `payment_methods`, `bookings`, dan `venue_configs`.

3. **Salin dan sesuaikan file konfigurasi `.env`:**
   ```bash
   cp .env.example .env
   ```
   Sesuaikan `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, dan `CORS_ORIGIN` (default frontend Vite: `http://localhost:5173`).

4. **Generate hash kata sandi akun demo (`bcryptjs`):**
   ```bash
   npm run seed:passwords
   ```
   Akun bawaan setelah skrip dijalankan:
   - Pelanggan: `rizky.pratama@example.com` / `nadia.putri@example.com` — sandi `password123`
   - Admin: `admin.arena@arenabook.id` — sandi `admin123`

5. **Jalankan server:**
   ```bash
   # Mode development (auto-reload)
   npm run dev

   # Mode production
   npm start
   ```
   Server aktif secara default di `http://localhost:5000/api/v1`.

## Ringkasan Endpoint (`/api/v1`)

| Modul | Method & Path | Akses | Keterangan |
|---|---|---|---|
| Health | `GET /health` | Publik | Cek status server & koneksi pool MySQL (`SELECT 1`). |
| Auth | `POST /auth/register` | Publik | Daftar akun baru (server selalu memaksa `user_role = 'Pelanggan'`). |
| Auth | `POST /auth/login` | Publik | Login dengan email atau nomor WhatsApp (`08xx` / `+628xx`). |
| Auth | `GET /auth/me` | Bearer JWT | Mengambil profil pengguna yang sedang login. |
| Courts | `GET /courts` | Publik | Daftar lapangan (filter opsional `?sport_type=Futsal\|Badminton`). |
| Courts | `GET /courts/:id` | Publik | Detail lapangan beserta fasilitas & tata tertib. |
| Courts | `GET /schedules` | Publik | Ketersediaan slot jam per lapangan (`?booking_date=YYYY-MM-DD`). |
| Payments | `GET /payment-methods` | Publik | Daftar metode pembayaran aktif. |
| Bookings | `POST /bookings` | Bearer JWT | Buat pemesanan dalam transaksi SQL (`FOR UPDATE` + anti double-booking). |
| Bookings | `GET /bookings` | Bearer JWT | Riwayat pemesanan (Pelanggan hanya miliknya; Admin semua). |
| Bookings | `GET /bookings/:id` | Bearer JWT | Detail pemesanan (pemilik atau Admin). |
| Bookings | `PATCH /bookings/:id/cancel` | Bearer JWT | Batalkan booking (`Menunggu Pembayaran` untuk Pelanggan). |
| Bookings | `POST /bookings/:id/simulate-payment` | Bearer JWT | Simulasi bayar `success` / `failure` (`is_simulation: true`). |
| Bookings | `GET /bookings/:id/ticket` | Bearer JWT | Data E-Tiket (hanya jika `Terkonfirmasi` & `Berhasil`). |
| Admin | `PATCH /admin/courts/:id/price` | Admin | Ubah tarif sewa per jam (`hourly_rate`). |
| Admin | `PATCH /admin/courts/:id/status` | Admin | Ubah status lapangan (`Tersedia` / `Pemeliharaan`). |
| Admin | `PATCH /admin/bookings/:id/cashier-confirm` | Admin | Konfirmasi pembayaran tunai di kasir GOR. |
| Admin | `GET /admin/users` | Admin | Daftar semua pengguna tanpa `password_hash`. |
| Admin | `POST /admin/users` | Admin | Tambah akun Admin/Pengguna baru. |
| Admin | `PATCH /admin/users/:id/role` | Admin | Ubah role pengguna (`Pelanggan` / `Admin`). |
| Admin | `DELETE /admin/users/:id` | Admin | Hapus akun pengguna (dilarang hapus akun sendiri). |
| Admin | `GET /admin/reports` | Admin | Ringkasan omzet (`payment_status = 'Berhasil'`) & daftar transaksi. |
| Admin | `GET /admin/reports/export` | Admin | Unduh laporan CSV ber-encoding UTF-8 BOM. |

## Integrasi Opsional ke Frontend (React + Vite)

- Pastikan `CORS_ORIGIN` di `backend/.env` sesuai dengan URL origin frontend (mis. `http://localhost:5173`).
- Arahkan base URL API pada frontend ke `http://localhost:5000/api/v1` (misalnya melalui variabel lingkungan `VITE_API_BASE_URL=http://localhost:5000/api/v1`).
- Sertakan header `Authorization: Bearer <token>` untuk seluruh endpoint terproteksi `/auth/me`, `/bookings/*`, dan `/admin/*`.
- Respons selalu menggunakan envelope `{ success, message, data, meta }` (kecuali unduhan file CSV `/admin/reports/export`).
