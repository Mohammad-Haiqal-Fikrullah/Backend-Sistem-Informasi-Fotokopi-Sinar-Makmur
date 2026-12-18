import pool from '../config/database.js';

const BOOKING_SELECT_COLUMNS = `
  id, user_id, court_id, court_name_snapshot, sport_type_snapshot,
  DATE_FORMAT(booking_date, '%Y-%m-%d') AS booking_date,
  start_slot_time, duration_hours, hourly_rate_snapshot, total_amount,
  payment_status, booking_status, customer_name, customer_phone,
  payment_method_id, va_number, expires_at, paid_at, created_at, updated_at
`;

/**
 * Mengambil data lapangan dengan penguncian baris (FOR UPDATE) di dalam transaksi SQL.
 * @param {import('mysql2/promise').PoolConnection} conn
 * @param {string} courtId
 */
export async function findCourtForUpdate(conn, courtId) {
  const [rows] = await conn.execute(
    `SELECT id, court_name, sport_type, hourly_rate, operational_status, open_hour, close_hour
     FROM courts
     WHERE id = ?
     LIMIT 1
     FOR UPDATE`,
    [courtId]
  );
  return rows[0] || null;
}

/**
 * Memeriksa apakah slot waktu mulai tersedia dan aktif di tabel time_slots.
 * @param {import('mysql2/promise').PoolConnection} conn
 * @param {string} slotTime
 */
export async function findActiveTimeSlot(conn, slotTime) {
  const [rows] = await conn.execute(
    'SELECT id, slot_time FROM time_slots WHERE slot_time = ? AND is_active = 1 LIMIT 1',
    [slotTime]
  );
  return rows[0] || null;
}

/**
 * Mengambil metode pembayaran aktif berdasarkan ID.
 * @param {import('mysql2/promise').PoolConnection} conn
 * @param {string} paymentMethodId
 */
export async function findActivePaymentMethodById(conn, paymentMethodId) {
  const [rows] = await conn.execute(
    'SELECT id, method_name, is_active FROM payment_methods WHERE id = ? AND is_active = 1 LIMIT 1',
    [paymentMethodId]
  );
  return rows[0] || null;
}

/**
 * Membatalkan otomatis booking berstatus 'Menunggu Pembayaran' yang sudah melewati expires_at.
 * Dapat dijalankan memakai koneksi transaksi maupun pool biasa.
 * @param {import('mysql2/promise').Pool|import('mysql2/promise').PoolConnection} executor
 */
export async function expireOverdueBookings(executor = pool) {
  const [result] = await executor.execute(
    `UPDATE bookings
     SET booking_status = 'Dibatalkan',
         payment_status = 'Gagal'
     WHERE booking_status = 'Menunggu Pembayaran'
       AND expires_at IS NOT NULL
       AND expires_at <= NOW()`
  );
  return result.affectedRows;
}

/**
 * Mengunci dan membaca booking aktif pada lapangan & tanggal tertentu untuk deteksi bentrok jadwal.
 * @param {import('mysql2/promise').PoolConnection} conn
 * @param {string} courtId
 * @param {string} bookingDate
 */
export async function findBlockingBookingsForUpdate(conn, courtId, bookingDate) {
  const [rows] = await conn.execute(
    `SELECT id, start_slot_time, duration_hours, booking_status
     FROM bookings
     WHERE court_id = ?
       AND booking_date = ?
       AND (
         booking_status = 'Terkonfirmasi'
         OR (
           booking_status = 'Menunggu Pembayaran'
           AND (expires_at IS NULL OR expires_at > NOW())
         )
       )
     FOR UPDATE`,
    [courtId, bookingDate]
  );
  return rows;
}

/**
 * Mengunci baris-baris booking pada tanggal yang sama untuk menentukan nomor urut ID AB-YYYYMMDD-XXX.
 * @param {import('mysql2/promise').PoolConnection} conn
 * @param {string} idPrefix Misal 'AB-20261205-%'
 */
export async function findBookingIdsByPrefixForUpdate(conn, idPrefix) {
  const [rows] = await conn.execute(
    'SELECT id FROM bookings WHERE id LIKE ? FOR UPDATE',
    [idPrefix]
  );
  return rows.map((row) => row.id);
}

/**
 * Mengambil nilai konfigurasi venue berdasarkan config_key.
 * @param {import('mysql2/promise').Pool|import('mysql2/promise').PoolConnection} executor
 * @param {string} configKey
 */
export async function getVenueConfigValue(executor, configKey) {
  const [rows] = await executor.execute(
    'SELECT config_value FROM venue_configs WHERE config_key = ? LIMIT 1',
    [configKey]
  );
  return rows[0]?.config_value ?? null;
}

/**
 * Menyimpan baris pemesanan baru di dalam transaksi SQL dengan expires_at berbasis jam server DB.
 * @param {import('mysql2/promise').PoolConnection} conn
 */
export async function insertBooking(conn, data) {
  await conn.execute(
    `INSERT INTO bookings (
      id, user_id, court_id, court_name_snapshot, sport_type_snapshot,
      booking_date, start_slot_time, duration_hours, hourly_rate_snapshot, total_amount,
      payment_status, booking_status, customer_name, customer_phone,
      payment_method_id, va_number, expires_at
    ) VALUES (
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      'Tertunda', 'Menunggu Pembayaran', ?, ?,
      ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE)
    )`,
    [
      data.id,
      data.user_id,
      data.court_id,
      data.court_name_snapshot,
      data.sport_type_snapshot,
      data.booking_date,
      data.start_slot_time,
      data.duration_hours,
      data.hourly_rate_snapshot,
      data.total_amount,
      data.customer_name,
      data.customer_phone,
      data.payment_method_id,
      data.va_number,
      data.expiry_minutes,
    ]
  );

  return findBookingById(data.id, conn);
}

/**
 * Mengambil satu data pemesanan berdasarkan ID.
 * @param {string} bookingId
 * @param {import('mysql2/promise').Pool|import('mysql2/promise').PoolConnection} executor
 */
export async function findBookingById(bookingId, executor = pool) {
  const [rows] = await executor.execute(
    `SELECT ${BOOKING_SELECT_COLUMNS}
     FROM bookings
     WHERE id = ?
     LIMIT 1`,
    [bookingId]
  );
  return rows[0] || null;
}

/**
 * Mengunci satu baris pemesanan (FOR UPDATE) beserta indikator apakah sudah melewati expires_at.
 * @param {import('mysql2/promise').PoolConnection} conn
 * @param {string} bookingId
 */
export async function findBookingByIdForUpdate(conn, bookingId) {
  const [rows] = await conn.execute(
    `SELECT ${BOOKING_SELECT_COLUMNS},
       CASE
         WHEN expires_at IS NOT NULL AND expires_at <= NOW() THEN 1
         ELSE 0
       END AS is_expired
     FROM bookings
     WHERE id = ?
     LIMIT 1
     FOR UPDATE`,
    [bookingId]
  );
  return rows[0] || null;
}

/**
 * Mengambil daftar pemesanan terfilter dan terpaginasi.
 * Pelanggan dibatasi hanya pada user_id miliknya; Admin dapat melihat seluruh pemesanan.
 */
export async function findBookings({ userId, bookingStatus, search, limit, offset }) {
  const conditions = [];
  const params = [];

  if (userId) {
    conditions.push('user_id = ?');
    params.push(userId);
  }

  if (bookingStatus) {
    conditions.push('booking_status = ?');
    params.push(bookingStatus);
  }

  if (search) {
    const keyword = `%${search}%`;
    conditions.push(
      '(id LIKE ? OR customer_name LIKE ? OR court_name_snapshot LIKE ?)'
    );
    params.push(keyword, keyword, keyword);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total FROM bookings ${whereClause}`,
    params
  );
  const total = Number(countRows[0]?.total || 0);

  const [rows] = await pool.query(
    `SELECT ${BOOKING_SELECT_COLUMNS}
     FROM bookings
     ${whereClause}
     ORDER BY created_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  return { rows, total };
}

/**
 * Memperbarui status pembatalan pemesanan di dalam transaksi.
 * @param {import('mysql2/promise').PoolConnection} conn
 * @param {string} bookingId
 */
export async function markBookingCancelled(conn, bookingId) {
  await conn.execute(
    `UPDATE bookings
     SET booking_status = 'Dibatalkan',
         payment_status = CASE
           WHEN payment_status = 'Tertunda' THEN 'Gagal'
           ELSE payment_status
         END
     WHERE id = ?`,
    [bookingId]
  );
  return findBookingById(bookingId, conn);
}

/**
 * Memperbarui status pemesanan menjadi lunas dan terkonfirmasi oleh simulasi pembayaran.
 * @param {import('mysql2/promise').PoolConnection} conn
 * @param {string} bookingId
 */
export async function markBookingPaid(conn, bookingId) {
  await conn.execute(
    `UPDATE bookings
     SET payment_status = 'Berhasil',
         booking_status = 'Terkonfirmasi',
         paid_at = NOW()
     WHERE id = ?`,
    [bookingId]
  );
  return findBookingById(bookingId, conn);
}

/**
 * Memperbarui status pemesanan menjadi gagal/dibatalkan oleh simulasi pembayaran atau kadaluwarsa.
 * @param {import('mysql2/promise').PoolConnection} conn
 * @param {string} bookingId
 */
export async function markBookingPaymentFailed(conn, bookingId) {
  await conn.execute(
    `UPDATE bookings
     SET payment_status = 'Gagal',
         booking_status = 'Dibatalkan'
     WHERE id = ?`,
    [bookingId]
  );
  return findBookingById(bookingId, conn);
}
