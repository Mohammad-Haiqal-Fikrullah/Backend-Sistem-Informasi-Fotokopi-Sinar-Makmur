import * as bookingRepository from '../repositories/bookingRepository.js';
import * as reportRepository from '../repositories/reportRepository.js';
import AppError from '../utils/appError.js';
import { parseUtcDayNumber } from '../utils/dateTime.js';
import { formatBooking } from './bookingService.js';

const VALID_SPORT_TYPES = ['Futsal', 'Badminton'];
const VALID_BOOKING_STATUSES = ['Terkonfirmasi', 'Menunggu Pembayaran', 'Dibatalkan'];
const UTF8_BOM = '\uFEFF';

/**
 * Memvalidasi dan menormalkan parameter filter laporan transaksi Admin.
 */
function parseReportFilters(query = {}) {
  const filters = {};

  if (query.date_from !== undefined && query.date_from !== '') {
    const dateFrom = String(query.date_from).trim();
    if (parseUtcDayNumber(dateFrom) === null) {
      throw new AppError('Format date_from tidak valid. Gunakan YYYY-MM-DD', 400);
    }
    filters.dateFrom = dateFrom;
  }

  if (query.date_to !== undefined && query.date_to !== '') {
    const dateTo = String(query.date_to).trim();
    if (parseUtcDayNumber(dateTo) === null) {
      throw new AppError('Format date_to tidak valid. Gunakan YYYY-MM-DD', 400);
    }
    filters.dateTo = dateTo;
  }

  if (filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo) {
    throw new AppError('date_from tidak boleh lebih besar dari date_to', 400);
  }

  if (query.sport_type !== undefined && query.sport_type !== '') {
    if (!VALID_SPORT_TYPES.includes(query.sport_type)) {
      throw new AppError('Parameter sport_type harus berupa Futsal atau Badminton', 400);
    }
    filters.sportType = query.sport_type;
  }

  if (query.booking_status !== undefined && query.booking_status !== '') {
    if (!VALID_BOOKING_STATUSES.includes(query.booking_status)) {
      throw new AppError(
        'Parameter booking_status harus berupa Terkonfirmasi, Menunggu Pembayaran, atau Dibatalkan',
        400
      );
    }
    filters.bookingStatus = query.booking_status;
  }

  return filters;
}

/**
 * Mengamankan nilai sel CSV sesuai RFC-4180 dan mencegah CSV formula injection.
 */
function escapeCsvCell(rawValue) {
  let str = rawValue === null || rawValue === undefined ? '' : String(rawValue);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Menghitung ringkasan omzet dan mengambil daftar transaksi terfilter.
 * Aturan wajib audit: total pendapatan HANYA menjumlahkan baris dengan payment_status = 'Berhasil'.
 */
export async function getTransactionReport(query = {}) {
  const filters = parseReportFilters(query);

  await bookingRepository.expireOverdueBookings();
  const rows = await reportRepository.findFilteredTransactions(filters);
  const transactions = rows.map(formatBooking);

  const summary = {
    total_bookings: transactions.length,
    confirmed_count: 0,
    pending_count: 0,
    cancelled_count: 0,
    total_revenue: 0,
    futsal_revenue: 0,
    badminton_revenue: 0,
  };

  for (const tx of transactions) {
    if (tx.booking_status === 'Terkonfirmasi') {
      summary.confirmed_count += 1;
    } else if (tx.booking_status === 'Menunggu Pembayaran') {
      summary.pending_count += 1;
    } else if (tx.booking_status === 'Dibatalkan') {
      summary.cancelled_count += 1;
    }

    // Hanya menjumlahkan pendapatan untuk transaksi yang benar-benar lunas ('Berhasil')
    if (tx.payment_status === 'Berhasil') {
      summary.total_revenue += tx.total_amount;
      if (tx.sport_type_snapshot === 'Futsal') {
        summary.futsal_revenue += tx.total_amount;
      } else if (tx.sport_type_snapshot === 'Badminton') {
        summary.badminton_revenue += tx.total_amount;
      }
    }
  }

  return { summary, transactions };
}

/**
 * Menghasilkan file CSV ber-encoding UTF-8 BOM dari laporan transaksi terfilter.
 */
export async function exportTransactionReportCsv(query = {}) {
  const { transactions } = await getTransactionReport(query);

  const headers = [
    'ID Booking',
    'Tanggal',
    'Jam Mulai',
    'Durasi (Jam)',
    'Lapangan',
    'Cabang Olahraga',
    'Pemesan',
    'No WhatsApp',
    'Metode Pembayaran',
    'Status Pembayaran',
    'Status Pemesanan',
    'Tarif Per Jam',
    'Total Biaya',
    'Waktu Bayar',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const tx of transactions) {
    const row = [
      tx.id,
      tx.booking_date,
      tx.start_slot_time,
      tx.duration_hours,
      tx.court_name_snapshot,
      tx.sport_type_snapshot,
      tx.customer_name,
      tx.customer_phone,
      tx.payment_method_id,
      tx.payment_status,
      tx.booking_status,
      tx.hourly_rate_snapshot,
      tx.total_amount,
      tx.paid_at || '',
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return `${UTF8_BOM}${lines.join('\r\n')}\r\n`;
}
