import pool from '../config/database.js';

/**
 * Mengambil daftar transaksi terfilter untuk laporan keuangan Admin.
 * Menggunakan parameterized query (?) untuk seluruh filter opsional.
 */
export async function findFilteredTransactions(filters = {}) {
  const conditions = [];
  const params = [];

  if (filters.dateFrom) {
    conditions.push('booking_date >= ?');
    params.push(filters.dateFrom);
  }

  if (filters.dateTo) {
    conditions.push('booking_date <= ?');
    params.push(filters.dateTo);
  }

  if (filters.sportType) {
    conditions.push('sport_type_snapshot = ?');
    params.push(filters.sportType);
  }

  if (filters.bookingStatus) {
    conditions.push('booking_status = ?');
    params.push(filters.bookingStatus);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [rows] = await pool.execute(
    `SELECT
       id, user_id, court_id, court_name_snapshot, sport_type_snapshot,
       DATE_FORMAT(booking_date, '%Y-%m-%d') AS booking_date,
       start_slot_time, duration_hours, hourly_rate_snapshot, total_amount,
       payment_status, booking_status, customer_name, customer_phone,
       payment_method_id, va_number, expires_at, paid_at, created_at
     FROM bookings
     ${whereClause}
     ORDER BY booking_date DESC, start_slot_time DESC, id DESC`,
    params
  );

  return rows;
}
