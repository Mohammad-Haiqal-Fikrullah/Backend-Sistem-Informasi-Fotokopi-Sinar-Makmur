-- ============================================================================
-- demoData.sql — Skema Database & Data Awal (Seed) ArenaBook Backend
-- Target DBMS : MySQL 8.0+
-- Sumber Data : src/data/mockData.js (Frontend ArenaBook — Arena Panggulaan)
-- Catatan     : Seluruh nama kolom menghindari reserved keywords SQL.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS arenabook_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE arenabook_db;

-- ----------------------------------------------------------------------------
-- 1. TABEL PENGGUNA (users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  phone_number VARCHAR(30) NOT NULL,
  user_role ENUM('Pelanggan', 'Admin') NOT NULL DEFAULT 'Pelanggan',
  password_hash VARCHAR(255) NOT NULL,
  initials VARCHAR(8) NOT NULL,
  badge_label VARCHAR(60) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_phone (phone_number),
  KEY idx_users_role (user_role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. TABEL LAPANGAN (courts)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS courts (
  id VARCHAR(20) NOT NULL,
  court_name VARCHAR(120) NOT NULL,
  sport_type ENUM('Futsal', 'Badminton') NOT NULL,
  hourly_rate INT UNSIGNED NOT NULL,
  capacity_label VARCHAR(100) NOT NULL,
  surface_material VARCHAR(120) NOT NULL,
  operational_status ENUM('Tersedia', 'Pemeliharaan') NOT NULL DEFAULT 'Tersedia',
  open_hour VARCHAR(5) NOT NULL DEFAULT '08:00',
  close_hour VARCHAR(5) NOT NULL DEFAULT '22:00',
  description_text TEXT NOT NULL,
  facilities_json JSON NOT NULL,
  rules_json JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_courts_sport_type (sport_type),
  KEY idx_courts_operational_status (operational_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. TABEL SLOT WAKTU OPERASIONAL (time_slots)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS time_slots (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  slot_time VARCHAR(5) NOT NULL,
  sort_order INT UNSIGNED NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_time_slots_slot_time (slot_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. TABEL METODE PEMBAYARAN (payment_methods)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_methods (
  id VARCHAR(50) NOT NULL,
  method_name VARCHAR(80) NOT NULL,
  method_category VARCHAR(40) NOT NULL,
  description_text VARCHAR(255) NOT NULL,
  icon_key VARCHAR(40) NOT NULL,
  badge_label VARCHAR(30) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. TABEL PEMESANAN (bookings)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
  id VARCHAR(32) NOT NULL,
  user_id VARCHAR(64) NULL,
  court_id VARCHAR(20) NOT NULL,
  court_name_snapshot VARCHAR(120) NOT NULL,
  sport_type_snapshot ENUM('Futsal', 'Badminton') NOT NULL,
  booking_date DATE NOT NULL,
  start_slot_time VARCHAR(5) NOT NULL,
  duration_hours TINYINT UNSIGNED NOT NULL DEFAULT 1,
  hourly_rate_snapshot INT UNSIGNED NOT NULL,
  total_amount INT UNSIGNED NOT NULL,
  payment_status ENUM('Tertunda', 'Berhasil', 'Gagal') NOT NULL DEFAULT 'Tertunda',
  booking_status ENUM('Menunggu Pembayaran', 'Terkonfirmasi', 'Dibatalkan') NOT NULL DEFAULT 'Menunggu Pembayaran',
  customer_name VARCHAR(120) NOT NULL,
  customer_phone VARCHAR(30) NOT NULL,
  payment_method_id VARCHAR(50) NOT NULL,
  va_number VARCHAR(40) NULL,
  expires_at DATETIME NULL,
  paid_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bookings_court_date (court_id, booking_date),
  KEY idx_bookings_user_id (user_id),
  KEY idx_bookings_status (booking_status, payment_status),
  KEY idx_bookings_date (booking_date),
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_bookings_court FOREIGN KEY (court_id) REFERENCES courts (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_bookings_payment_method FOREIGN KEY (payment_method_id) REFERENCES payment_methods (id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. TABEL KONFIGURASI VENUE (venue_configs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS venue_configs (
  config_key VARCHAR(64) NOT NULL,
  config_value TEXT NOT NULL,
  description_text VARCHAR(255) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (config_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- DATA AWAL (SEED DATA) — SESUAI src/data/mockData.js
-- ============================================================================

-- 1. Seed Pengguna Demo
-- Catatan password_hash:
--   Placeholder hash wajib di-generate ulang menggunakan bcryptjs saat Phase 2
--   (sandi akun contoh di frontend: Pelanggan = "password123", Admin = "admin123").
INSERT INTO users (id, full_name, email, phone_number, user_role, password_hash, initials, badge_label, is_active)
VALUES
  ('usr-1', 'Rizky Pratama', 'rizky.pratama@example.com', '081234567890', 'Pelanggan', '__SEED_BCRYPT_PASSWORD123__', 'RP', NULL, 1),
  ('usr-2', 'Nadia Putri', 'nadia.putri@example.com', '085798765432', 'Pelanggan', '__SEED_BCRYPT_PASSWORD123__', 'NP', NULL, 1),
  ('admin-1', 'Admin Arena Panggulaan', 'admin.arena@arenabook.id', '081100008888', 'Admin', '__SEED_BCRYPT_ADMIN123__', 'AD', 'Admin Venue', 1)
ON DUPLICATE KEY UPDATE
  full_name = VALUES(full_name),
  phone_number = VALUES(phone_number),
  user_role = VALUES(user_role),
  initials = VALUES(initials),
  badge_label = VALUES(badge_label);

-- 2. Seed Lapangan Arena Panggulaan
INSERT INTO courts (
  id, court_name, sport_type, hourly_rate, capacity_label,
  surface_material, operational_status, open_hour, close_hour,
  description_text, facilities_json, rules_json
)
VALUES
  (
    'FUT-01',
    'Ben Stadium',
    'Futsal',
    150000,
    '5 vs 5 (10–12 pemain)',
    'Lantai vinyl biru',
    'Tersedia',
    '08:00',
    '22:00',
    'Lapangan futsal indoor untuk latihan, sparring, dan turnamen kecil.',
    JSON_ARRAY('[ISI FASILITAS LAPANGAN FUTSAL]'),
    JSON_ARRAY(
      'Wajib menggunakan sepatu futsal',
      'Dilarang merokok di area lapangan',
      'Harap hadir 10 menit sebelum slot dimulai'
    )
  ),
  (
    'BDM-01',
    'Lapangan Bulu Tangkis Panggulaan',
    'Badminton',
    50000,
    '2–4 pemain (tunggal / ganda)',
    'Lantai hijau',
    'Tersedia',
    '08:00',
    '22:00',
    'Lapangan badminton indoor untuk permainan tunggal maupun ganda.',
    JSON_ARRAY('[ISI FASILITAS LAPANGAN BADMINTON]'),
    JSON_ARRAY(
      'Wajib mengenakan sepatu olahraga dalam ruangan',
      'Dilarang memakai sepatu berbekas kotoran ke lapangan',
      'Maksimal 4 pemain per slot'
    )
  )
ON DUPLICATE KEY UPDATE
  court_name = VALUES(court_name),
  sport_type = VALUES(sport_type),
  hourly_rate = VALUES(hourly_rate),
  capacity_label = VALUES(capacity_label),
  surface_material = VALUES(surface_material),
  operational_status = VALUES(operational_status),
  description_text = VALUES(description_text),
  facilities_json = VALUES(facilities_json),
  rules_json = VALUES(rules_json);

-- 3. Seed Slot Waktu (08:00 - 21:00)
INSERT INTO time_slots (slot_time, sort_order, is_active)
VALUES
  ('08:00', 1, 1),
  ('09:00', 2, 1),
  ('10:00', 3, 1),
  ('11:00', 4, 1),
  ('12:00', 5, 1),
  ('13:00', 6, 1),
  ('14:00', 7, 1),
  ('15:00', 8, 1),
  ('16:00', 9, 1),
  ('17:00', 10, 1),
  ('18:00', 11, 1),
  ('19:00', 12, 1),
  ('20:00', 13, 1),
  ('21:00', 14, 1)
ON DUPLICATE KEY UPDATE
  sort_order = VALUES(sort_order),
  is_active = VALUES(is_active);

-- 4. Seed Metode Pembayaran
INSERT INTO payment_methods (id, method_name, method_category, description_text, icon_key, badge_label, is_active, sort_order)
VALUES
  ('QRIS', 'QRIS', 'QR Code', 'Scan via GoPay, BCA, OVO, Dana, ShopeePay, dll.', 'QrCode', 'Instan', 1, 1),
  ('BCA Virtual Account', 'BCA Virtual Account', 'Virtual Account', 'Transfer dari m-BCA atau KlikBCA', 'Landmark', 'Otomatis', 1, 2),
  ('Mandiri Virtual Account', 'Mandiri Virtual Account', 'Virtual Account', 'Transfer via Livin by Mandiri atau ATM Mandiri', 'Building2', 'Otomatis', 1, 3),
  ('GoPay / E-Wallet', 'GoPay / E-Wallet', 'E-Wallet', 'Pembayaran dari aplikasi e-wallet', 'Smartphone', 'Cepat', 1, 4),
  ('Tunai (Kasir)', 'Tunai di Kasir', 'Tunai', 'Bayar langsung ke kasir GOR. Status dikonfirmasi oleh Admin.', 'Banknote', 'Offline', 1, 5)
ON DUPLICATE KEY UPDATE
  method_name = VALUES(method_name),
  method_category = VALUES(method_category),
  description_text = VALUES(description_text),
  badge_label = VALUES(badge_label),
  sort_order = VALUES(sort_order);

-- 5. Seed Pemesanan Contoh (tanggal relatif terhadap CURDATE())
INSERT IGNORE INTO bookings (
  id, user_id, court_id, court_name_snapshot, sport_type_snapshot,
  booking_date, start_slot_time, duration_hours, hourly_rate_snapshot, total_amount,
  payment_status, booking_status, customer_name, customer_phone,
  payment_method_id, va_number, expires_at, paid_at
)
VALUES
  (
    CONCAT('AB-', DATE_FORMAT(DATE_ADD(CURDATE(), INTERVAL 1 DAY), '%Y%m%d'), '-001'),
    'usr-1',
    'FUT-01',
    'Ben Stadium',
    'Futsal',
    DATE_ADD(CURDATE(), INTERVAL 1 DAY),
    '19:00',
    2,
    150000,
    300000,
    'Berhasil',
    'Terkonfirmasi',
    'Rizky Pratama',
    '0812-3456-7890',
    'QRIS',
    NULL,
    NULL,
    NOW()
  ),
  (
    CONCAT('AB-', DATE_FORMAT(DATE_ADD(CURDATE(), INTERVAL 2 DAY), '%Y%m%d'), '-002'),
    'usr-2',
    'BDM-01',
    'Lapangan Bulu Tangkis Panggulaan',
    'Badminton',
    DATE_ADD(CURDATE(), INTERVAL 2 DAY),
    '10:00',
    1,
    50000,
    50000,
    'Tertunda',
    'Menunggu Pembayaran',
    'Nadia Putri',
    '0857-9876-5432',
    'BCA Virtual Account',
    '8808085798765432',
    DATE_ADD(NOW(), INTERVAL 30 MINUTE),
    NULL
  ),
  (
    CONCAT('AB-', DATE_FORMAT(DATE_ADD(CURDATE(), INTERVAL 3 DAY), '%Y%m%d'), '-003'),
    NULL,
    'FUT-01',
    'Ben Stadium',
    'Futsal',
    DATE_ADD(CURDATE(), INTERVAL 3 DAY),
    '15:00',
    1,
    150000,
    150000,
    'Berhasil',
    'Terkonfirmasi',
    'Fajar Ramadhan',
    '0813-1122-3344',
    'Mandiri Virtual Account',
    '8902081311223344',
    NULL,
    NOW()
  ),
  (
    CONCAT('AB-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), '%Y%m%d'), '-004'),
    NULL,
    'BDM-01',
    'Lapangan Bulu Tangkis Panggulaan',
    'Badminton',
    DATE_SUB(CURDATE(), INTERVAL 1 DAY),
    '16:00',
    2,
    50000,
    100000,
    'Berhasil',
    'Terkonfirmasi',
    'Budi Santoso',
    '0821-9988-7766',
    'QRIS',
    NULL,
    NULL,
    NOW()
  ),
  (
    CONCAT('AB-', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 2 DAY), '%Y%m%d'), '-005'),
    NULL,
    'FUT-01',
    'Ben Stadium',
    'Futsal',
    DATE_SUB(CURDATE(), INTERVAL 2 DAY),
    '17:00',
    1,
    150000,
    150000,
    'Gagal',
    'Dibatalkan',
    'Arya Permana',
    '0878-5544-3322',
    'GoPay / E-Wallet',
    NULL,
    NULL,
    NULL
  );

-- 6. Seed Konfigurasi Venue Arena Panggulaan
INSERT INTO venue_configs (config_key, config_value, description_text)
VALUES
  ('venue_name', 'Arena Panggulaan', 'Nama pengelola tunggal GOR ArenaBook'),
  ('venue_whatsapp', '[ISI NOMOR WHATSAPP GOR]', 'Kontak WhatsApp resmi petugas lapangan'),
  ('booking_max_days_ahead', '30', 'Batas maksimal hari pemesanan ke depan'),
  ('payment_expiry_minutes', '30', 'Batas waktu tunggu pembayaran sebelum dibatalkan otomatis'),
  ('simulation_mode', 'true', 'Penanda bahwa pembayaran masih berjalan dalam mode simulasi')
ON DUPLICATE KEY UPDATE
  config_value = VALUES(config_value),
  description_text = VALUES(description_text);
