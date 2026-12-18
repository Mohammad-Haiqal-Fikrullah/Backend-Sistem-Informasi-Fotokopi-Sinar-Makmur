import pool from '../config/database.js';

const COURT_COLUMNS = `
  id, court_name, sport_type, hourly_rate, capacity_label,
  surface_material, operational_status, open_hour, close_hour,
  description_text, facilities_json, rules_json
`;

/**
 * Mengambil daftar seluruh lapangan dengan filter opsional berdasarkan sport_type.
 * @param {{ sport_type?: string }} filters
 */
export async function findAllCourts(filters = {}) {
  const conditions = [];
  const params = [];

  if (filters.sport_type) {
    conditions.push('sport_type = ?');
    params.push(filters.sport_type);
  }

  if (filters.court_id) {
    conditions.push('id = ?');
    params.push(filters.court_id);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `SELECT ${COURT_COLUMNS} FROM courts ${whereClause} ORDER BY id ASC`;

  const [rows] = await pool.execute(sql, params);
  return rows;
}

/**
 * Mengambil detail satu lapangan berdasarkan ID.
 * @param {string} courtId
 */
export async function findCourtById(courtId) {
  const [rows] = await pool.execute(
    `SELECT ${COURT_COLUMNS} FROM courts WHERE id = ? LIMIT 1`,
    [courtId]
  );
  return rows[0] || null;
}

/**
 * Memperbarui tarif sewa per jam lapangan (khusus Admin).
 * @param {string} courtId
 * @param {number} hourlyRate
 */
export async function updateCourtPrice(courtId, hourlyRate) {
  await pool.execute('UPDATE courts SET hourly_rate = ? WHERE id = ?', [hourlyRate, courtId]);
  return findCourtById(courtId);
}

/**
 * Memperbarui status operasional lapangan ('Tersedia' / 'Pemeliharaan') (khusus Admin).
 * @param {string} courtId
 * @param {'Tersedia'|'Pemeliharaan'} operationalStatus
 */
export async function updateCourtStatus(courtId, operationalStatus) {
  await pool.execute('UPDATE courts SET operational_status = ? WHERE id = ?', [
    operationalStatus,
    courtId,
  ]);
  return findCourtById(courtId);
}

/**
 * Mengambil daftar slot waktu operasional yang aktif terurut berdasarkan sort_order.
 */
export async function findActiveTimeSlots() {
  const [rows] = await pool.execute(
    'SELECT id, slot_time, sort_order FROM time_slots WHERE is_active = 1 ORDER BY sort_order ASC'
  );
  return rows;
}

/**
 * Mengambil daftar metode pembayaran aktif dari database.
 */
export async function findActivePaymentMethods() {
  const [rows] = await pool.execute(
    `SELECT id, method_name, method_category, description_text, icon_key, badge_label, sort_order
     FROM payment_methods
     WHERE is_active = 1
     ORDER BY sort_order ASC`
  );
  return rows;
}

/**
 * Membatalkan otomatis pemesanan berstatus 'Menunggu Pembayaran' yang sudah melewati expires_at
 * agar slot jadwal kembali tersedia saat dibaca oleh pengguna.
 */
export async function expireOverdueBookings() {
  const [result] = await pool.execute(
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
 * Mengambil seluruh pemesanan yang masih menahan slot pada tanggal tertentu
 * (status 'Terkonfirmasi' atau 'Menunggu Pembayaran' yang belum kedaluwarsa).
 * @param {string} bookingDate Format YYYY-MM-DD
 */
export async function findBlockingBookingsByDate(bookingDate) {
  const [rows] = await pool.execute(
    `SELECT id, court_id, start_slot_time, duration_hours, booking_status
     FROM bookings
     WHERE booking_date = ?
       AND (
         booking_status = 'Terkonfirmasi'
         OR (
           booking_status = 'Menunggu Pembayaran'
           AND (expires_at IS NULL OR expires_at > NOW())
         )
       )`,
    [bookingDate]
  );
  return rows;
}

/**
 * Mengambil nilai konfigurasi venue dari tabel venue_configs berdasarkan config_key.
 * @param {string} configKey
 * @returns {Promise<string|null>}
 */
export async function getVenueConfigValue(configKey) {
  const [rows] = await pool.execute(
    'SELECT config_value FROM venue_configs WHERE config_key = ? LIMIT 1',
    [configKey]
  );
  return rows[0]?.config_value ?? null;
}
