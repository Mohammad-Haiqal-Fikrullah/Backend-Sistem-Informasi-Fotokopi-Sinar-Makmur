# Spesifikasi REST API — ArenaBook (`/api/v1/*`)

Dokumen ini menjadi kontrak resmi antara frontend ArenaBook dan backend Express.js + MySQL. Penamaan field konsisten dengan [sot_backend/database/demoData.sql](../database/demoData.sql).

---

## 1. Konvensi Umum

### Base URL
`http://localhost:5000/api/v1` *(port dapat dikonfigurasi via `PORT` di `.env`)*

### Standard Response Envelope
Seluruh endpoint (selain unduhan file CSV) wajib mengembalikan format JSON berikut:

```json
{
  "success": true,
  "message": "Pesan ringkas hasil operasi",
  "data": {},
  "meta": null
}
```

### HTTP Status Codes
| Kode | Makna | Penggunaan Utama |
|---|---|---|
| `200` | OK | Permintaan GET/PATCH/POST non-create berhasil. |
| `201` | Created | Registrasi user, pembuatan booking, atau pembuatan admin berhasil. |
| `400` | Bad Request | Parameter atau format payload tidak valid. |
| `401` | Unauthorized | Token JWT tidak ada, tidak valid, atau kedaluwarsa; kredensial login salah. |
| `403` | Forbidden | Akses ditolak (misal Pelanggan mencoba endpoint `/admin/*` atau mengakses booking milik user lain). |
| `404` | Not Found | Data lapangan, booking, pengguna, atau rute tidak ditemukan. |
| `409` | Conflict | Duplikasi email/WhatsApp saat registrasi atau bentrok jadwal saat booking. |
| `422` | Unprocessable Entity | Pelanggaran aturan bisnis (misal lapangan dalam pemeliharaan, tanggal lampau, atau tiket belum lunas). |
| `500` | Internal Server Error | Kegagalan sistem/database tak terduga. |

### Autentikasi
Endpoint terproteksi mewajibkan header:
```http
Authorization: Bearer <jwt_token>
```

---

## 2. Health Check

### `GET /api/v1/health`
Memeriksa kesehatan server Express dan koneksi pool MySQL (`mysql2/promise`).
- **Akses:** Publik

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "ArenaBook API berjalan normal",
  "data": {
    "service": "arenabook-backend",
    "status": "ok",
    "database": "connected",
    "simulation_mode": true,
    "timestamp": "2026-12-04T13:30:00.000Z"
  },
  "meta": null
}
```

---

## 3. Modul Autentikasi (`/api/v1/auth`)

### `POST /api/v1/auth/register`
Mendaftarkan akun pelanggan baru. **Server selalu menetapkan `user_role = "Pelanggan"`** dan mengabaikan/menolak field role dari client.
- **Akses:** Publik

**Request Body:**
```json
{
  "full_name": "Budi Santoso",
  "email": "budi.santoso@example.com",
  "phone_number": "081234567899",
  "password": "password123",
  "confirm_password": "password123",
  "agree_terms": true
}
```

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Registrasi akun pelanggan berhasil",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "usr-1733319000000",
      "full_name": "Budi Santoso",
      "email": "budi.santoso@example.com",
      "phone_number": "081234567899",
      "user_role": "Pelanggan",
      "initials": "BS",
      "badge_label": null
    }
  },
  "meta": null
}
```

### `POST /api/v1/auth/login`
Login menggunakan email **atau** nomor WhatsApp (`08xx` / `+62xx` otomatis dinormalisasi).
- **Akses:** Publik

**Request Body:**
```json
{
  "identifier": "rizky.pratama@example.com",
  "password": "password123",
  "portal": "customer"
}
```
*(Opsional: `portal: "admin"` akan menolak jika akun yang masuk ternyata ber-role `Pelanggan`.)*

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Berhasil masuk",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": "usr-1",
      "full_name": "Rizky Pratama",
      "email": "rizky.pratama@example.com",
      "phone_number": "081234567890",
      "user_role": "Pelanggan",
      "initials": "RP",
      "badge_label": null
    }
  },
  "meta": null
}
```

### `GET /api/v1/auth/me`
Mengambil profil pengguna yang sedang login.
- **Akses:** Authenticated (`Pelanggan` / `Admin`)

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Profil pengguna berhasil diambil",
  "data": {
    "id": "usr-1",
    "full_name": "Rizky Pratama",
    "email": "rizky.pratama@example.com",
    "phone_number": "081234567890",
    "user_role": "Pelanggan",
    "initials": "RP",
    "badge_label": null
  },
  "meta": null
}
```

---

## 4. Modul Informasi Lapangan, Jadwal & Metode Bayar

### `GET /api/v1/courts`
Mengambil daftar lapangan Arena Panggulaan. Mendukung query opsional `?sport_type=Futsal|Badminton`.
- **Akses:** Publik

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Daftar lapangan berhasil diambil",
  "data": [
    {
      "id": "FUT-01",
      "court_name": "Ben Stadium",
      "sport_type": "Futsal",
      "hourly_rate": 150000,
      "capacity_label": "5 vs 5 (10–12 pemain)",
      "surface_material": "Lantai vinyl biru",
      "operational_status": "Tersedia",
      "open_hour": "08:00",
      "close_hour": "22:00",
      "description_text": "Lapangan futsal indoor untuk latihan, sparring, dan turnamen kecil.",
      "facilities": ["[ISI FASILITAS LAPANGAN FUTSAL]"],
      "rules": [
        "Wajib menggunakan sepatu futsal",
        "Dilarang merokok di area lapangan",
        "Harap hadir 10 menit sebelum slot dimulai"
      ]
    },
    {
      "id": "BDM-01",
      "court_name": "Lapangan Bulu Tangkis Panggulaan",
      "sport_type": "Badminton",
      "hourly_rate": 50000,
      "capacity_label": "2–4 pemain (tunggal / ganda)",
      "surface_material": "Lantai hijau",
      "operational_status": "Tersedia",
      "open_hour": "08:00",
      "close_hour": "22:00",
      "description_text": "Lapangan badminton indoor untuk permainan tunggal maupun ganda.",
      "facilities": ["[ISI FASILITAS LAPANGAN BADMINTON]"],
      "rules": [
        "Wajib mengenakan sepatu olahraga dalam ruangan",
        "Dilarang memakai sepatu berbekas kotoran ke lapangan",
        "Maksimal 4 pemain per slot"
      ]
    }
  ],
  "meta": {
    "total": 2
  }
}
```

### `GET /api/v1/courts/:id`
Mengambil detail satu lapangan berdasarkan ID (`FUT-01` atau `BDM-01`).
- **Akses:** Publik

### `GET /api/v1/schedules`
Mengambil ketersediaan slot jam per lapangan untuk tanggal tertentu.
- **Akses:** Publik
- **Query Params:** `booking_date=YYYY-MM-DD` (default hari ini; tanggal lampau atau > 30 hari ke depan ditolak `422`), `sport_type` (opsional), `court_id` (opsional).

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Jadwal ketersediaan berhasil diambil",
  "data": {
    "booking_date": "2026-12-05",
    "courts": [
      {
        "id": "FUT-01",
        "court_name": "Ben Stadium",
        "sport_type": "Futsal",
        "hourly_rate": 150000,
        "operational_status": "Tersedia",
        "slots": [
          { "slot_time": "08:00", "slot_status": "Tersedia", "is_bookable": true },
          { "slot_time": "19:00", "slot_status": "Terisi", "is_bookable": false },
          { "slot_time": "20:00", "slot_status": "Terisi", "is_bookable": false }
        ]
      }
    ]
  },
  "meta": {
    "total_available_slots": 25
  }
}
```

### `GET /api/v1/payment-methods`
Mengambil daftar metode pembayaran aktif dari tabel `payment_methods`.
- **Akses:** Publik

---

## 5. Modul Pemesanan, Simulasi Pembayaran & E-Tiket (`/api/v1/bookings`)

### `POST /api/v1/bookings`
Membuat pemesanan baru dalam transaksi SQL dengan deteksi bentrok jadwal.
- **Akses:** Authenticated (`Pelanggan` / `Admin`)

**Request Body:**
```json
{
  "court_id": "FUT-01",
  "booking_date": "2026-12-05",
  "start_slot_time": "19:00",
  "duration_hours": 2,
  "customer_name": "Rizky Pratama",
  "customer_phone": "0812-3456-7890",
  "payment_method_id": "QRIS"
}
```

**Response `201 Created`:**
```json
{
  "success": true,
  "message": "Pemesanan berhasil dibuat. Selesaikan pembayaran simulasi sebelum batas waktu.",
  "data": {
    "id": "AB-20261205-101",
    "user_id": "usr-1",
    "court_id": "FUT-01",
    "court_name_snapshot": "Ben Stadium",
    "sport_type_snapshot": "Futsal",
    "booking_date": "2026-12-05",
    "start_slot_time": "19:00",
    "duration_hours": 2,
    "hourly_rate_snapshot": 150000,
    "total_amount": 300000,
    "payment_status": "Tertunda",
    "booking_status": "Menunggu Pembayaran",
    "customer_name": "Rizky Pratama",
    "customer_phone": "0812-3456-7890",
    "payment_method_id": "QRIS",
    "va_number": null,
    "expires_at": "2026-12-04T14:00:00.000Z"
  },
  "meta": {
    "is_simulation": true
  }
}
```

**Error `409 Conflict` (Bentrok Jadwal):**
```json
{
  "success": false,
  "message": "Slot sudah terisi, silakan pilih jam lain",
  "data": {
    "conflicting_slots": ["19:00", "20:00"]
  },
  "meta": null
}
```

### `GET /api/v1/bookings`
Mengambil daftar riwayat pemesanan. Pelanggan hanya menerima pemesanan miliknya (`user_id = req.user.id`); Admin menerima semua pemesanan.
- **Akses:** Authenticated (`Pelanggan` / `Admin`)
- **Query Params:** `?booking_status=Terkonfirmasi|Menunggu Pembayaran|Dibatalkan&search=...&page=1&limit=10`

### `GET /api/v1/bookings/:id`
Mengambil detail satu pemesanan (hanya pemilik atau Admin).
- **Akses:** Authenticated (`Pelanggan` pemilik / `Admin`)

### `PATCH /api/v1/bookings/:id/cancel`
Membatalkan pemesanan. Pelanggan hanya boleh membatalkan pemesanan miliknya yang masih berstatus `Menunggu Pembayaran`.
- **Akses:** Authenticated (`Pelanggan` pemilik / `Admin`)

### `POST /api/v1/bookings/:id/simulate-payment`
Menyimulasikan penyelesaian atau kegagalan pembayaran (bukan transaksi uang nyata).
- **Akses:** Authenticated (`Pelanggan` pemilik / `Admin`)

**Request Body:**
```json
{
  "action": "success"
}
```
*(Nilai `action`: `"success"` atau `"failure"`)*

**Response `200 OK` (`action: "success"`):**
```json
{
  "success": true,
  "message": "Simulasi pembayaran berhasil. Pemesanan terkonfirmasi.",
  "data": {
    "id": "AB-20261205-101",
    "payment_status": "Berhasil",
    "booking_status": "Terkonfirmasi",
    "paid_at": "2026-12-04T13:35:00.000Z"
  },
  "meta": {
    "is_simulation": true,
    "notice": "Status ini dihasilkan oleh endpoint simulasi prototipe, bukan webhook bank/payment gateway nyata."
  }
}
```

### `GET /api/v1/bookings/:id/ticket`
Mengambil data E-Tiket Digital Pass. Hanya tersedia apabila `booking_status === 'Terkonfirmasi'` dan `payment_status === 'Berhasil'` (selain itu mengembalikan `422 Unprocessable Entity`).
- **Akses:** Authenticated (`Pelanggan` pemilik / `Admin`)

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "E-Tiket berhasil diambil",
  "data": {
    "booking_id": "AB-20261205-101",
    "ticket_ref": "AB-20261205-101-PASS",
    "venue_name": "Arena Panggulaan",
    "court_name": "Ben Stadium",
    "sport_type": "Futsal",
    "booking_date": "2026-12-05",
    "start_slot_time": "19:00",
    "duration_hours": 2,
    "customer_name": "Rizky Pratama",
    "payment_method_id": "QRIS",
    "total_amount": 300000,
    "booking_status": "Terkonfirmasi",
    "payment_status": "Berhasil"
  },
  "meta": null
}
```

---

## 6. Modul Admin & Laporan Keuangan (`/api/v1/admin`)

> **Seluruh endpoint `/api/v1/admin/*` wajib melewati `authenticateToken` dan `requireAdmin`.** Jika role adalah `Pelanggan`, server mengembalikan `403 Forbidden`.

### `PATCH /api/v1/admin/courts/:id/price`
Memperbarui tarif sewa per jam (`hourly_rate`).
**Request Body:** `{ "hourly_rate": 160000 }`

### `PATCH /api/v1/admin/courts/:id/status`
Mengubah status operasional lapangan (`Tersedia` / `Pemeliharaan`).
**Request Body:** `{ "operational_status": "Pemeliharaan" }`

### `PATCH /api/v1/admin/bookings/:id/cashier-confirm`
Konfirmasi pembayaran tunai di kasir GOR (`payment_status = 'Berhasil'`, `booking_status = 'Terkonfirmasi'`).

### `GET /api/v1/admin/users`
Mengambil daftar seluruh akun pengguna (tanpa field `password_hash`). Mendukung `?search=...`.

### `POST /api/v1/admin/users`
Membuat akun Admin baru (otorisasi khusus Admin).
**Request Body:**
```json
{
  "full_name": "Staf Kasir 2",
  "email": "kasir2@arenabook.id",
  "phone_number": "081122334455",
  "password": "passwordaman123",
  "user_role": "Admin"
}
```

### `PATCH /api/v1/admin/users/:id/role`
Mengubah `user_role` pengguna (`Pelanggan` / `Admin`).

### `DELETE /api/v1/admin/users/:id`
Menghapus atau menonaktifkan akun pengguna (admin tidak diperbolehkan menghapus akun dirinya sendiri).

### `GET /api/v1/admin/reports`
Mengambil ringkasan omzet dan daftar transaksi terfilter. Total pendapatan **hanya menghitung `payment_status = 'Berhasil'`**.
- **Query Params:** `?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD&sport_type=Futsal|Badminton&booking_status=...`

**Response `200 OK`:**
```json
{
  "success": true,
  "message": "Laporan transaksi berhasil diambil",
  "data": {
    "summary": {
      "total_bookings": 5,
      "confirmed_count": 3,
      "pending_count": 1,
      "cancelled_count": 1,
      "total_revenue": 550000,
      "futsal_revenue": 450000,
      "badminton_revenue": 100000
    },
    "transactions": []
  },
  "meta": null
}
```

### `GET /api/v1/admin/reports/export`
Mengunduh laporan transaksi sesuai filter query dalam format CSV (`Content-Type: text/csv; charset=utf-8` dengan UTF-8 BOM).
