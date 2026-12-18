import pool from '../config/database.js';
import * as bookingRepository from '../repositories/bookingRepository.js';
import AppError from '../utils/appError.js';
import { getWibNow, parseUtcDayNumber } from '../utils/dateTime.js';
import { normalizePhoneNumber } from '../utils/phoneNormalizer.js';

const VALID_BOOKING_STATUSES = ['Terkonfirmasi', 'Menunggu Pembayaran', 'Dibatalkan'];
const VALID_SIMULATION_ACTIONS = ['success', 'failure'];
const DEFAULT_MAX_DAYS_AHEAD = 30;
const DEFAULT_EXPIRY_MINUTES = 30;

/**
 * Mengonversi nilai tanggal dari MySQL menjadi string YYYY-MM-DD.
 */
function formatDateOnly(rawDate) {
  if (rawDate instanceof Date) {
    return rawDate.toISOString().slice(0, 10);
  }
  return String(rawDate).slice(0, 10);
}

/**
 * Mengonversi nilai datetime dari MySQL menjadi ISO string atau null.
 */
function formatNullableDateTime(rawDateTime) {
  if (!rawDateTime) {
    return null;
  }
  if (rawDateTime instanceof Date) {
    return rawDateTime.toISOString();
  }
  const parsed = new Date(rawDateTime);
  return Number.isNaN(parsed.getTime()) ? String(rawDateTime) : parsed.toISOString();
}

/**
 * Memformat baris tabel bookings ke bentuk respons API standar.
 */
export function formatBooking(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    court_id: row.court_id,
    court_name_snapshot: row.court_name_snapshot,
    sport_type_snapshot: row.sport_type_snapshot,
    booking_date: formatDateOnly(row.booking_date),
    start_slot_time: row.start_slot_time,
    duration_hours: Number(row.duration_hours),
    hourly_rate_snapshot: Number(row.hourly_rate_snapshot),
    total_amount: Number(row.total_amount),
    payment_status: row.payment_status,
    booking_status: row.booking_status,
    customer_name: row.customer_name,
    customer_phone: row.customer_phone,
    payment_method_id: row.payment_method_id,
    va_number: row.va_number ?? null,
    expires_at: formatNullableDateTime(row.expires_at),
    paid_at: formatNullableDateTime(row.paid_at),
  };
}

/**
 * Menghasilkan daftar slot jam yang ditempati oleh sebuah pemesanan.
 */
function expandSlotHours(startSlotTime, durationHours) {
  const startHour = Number(String(startSlotTime).split(':')[0]);
  const slots = [];
  for (let offset = 0; offset < durationHours; offset += 1) {
    slots.push(`${String(startHour + offset).padStart(2, '0')}:00`);
  }
  return slots;
}

/**
 * Menghasilkan nomor Virtual Account simulasi sesuai metode pembayaran.
 */
function generateSimulatedVaNumber(paymentMethodId, normalizedPhone) {
  if (paymentMethodId === 'BCA Virtual Account') {
    return `8808${normalizedPhone}`;
  }
  if (paymentMethodId === 'Mandiri Virtual Account') {
    return `8902${normalizedPhone}`;
  }
  return null;
}

/**
 * Menghasilkan ID pemesanan unik berformat AB-YYYYMMDD-XXX dari daftar ID tanggal tersebut.
 */
function generateNextBookingId(bookingDate, existingIds) {
  const compactDate = bookingDate.replace(/-/g, '');
  let maxSeq = 0;

  for (const existingId of existingIds) {
    const parts = String(existingId).split('-');
    const seq = Number.parseInt(parts[parts.length - 1], 10);
    if (Number.isInteger(seq) && seq > maxSeq) {
      maxSeq = seq;
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(3, '0');
  return `AB-${compactDate}-${nextSeq}`;
}

/**
 * Memastikan hanya pemilik booking atau Admin yang dapat mengakses booking terkait.
 */
function assertBookingAccess(user, booking) {
  if (user.user_role !== 'Admin' && booking.user_id !== user.id) {
    throw new AppError('Anda tidak memiliki izin mengakses pemesanan ini', 403);
  }
}

/**
 * Membuat pemesanan baru di dalam transaksi SQL dengan penguncian baris (FOR UPDATE),
 * deteksi bentrok jadwal multi-jam, dan kalkulasi total biaya otoritatif di server.
 */
export async function createBooking(user, payload, nowDate = new Date()) {
  const courtId = typeof payload.court_id === 'string' ? payload.court_id.trim() : '';
  const bookingDate =
    typeof payload.booking_date === 'string' ? payload.booking_date.trim() : '';
  const startSlotTime =
    typeof payload.start_slot_time === 'string' ? payload.start_slot_time.trim() : '';
  const durationHours = Number(payload.duration_hours);
  const customerName =
    typeof payload.customer_name === 'string' ? payload.customer_name.trim() : '';
  const normalizedPhone = normalizePhoneNumber(payload.customer_phone);
  const paymentMethodId =
    typeof payload.payment_method_id === 'string' ? payload.payment_method_id.trim() : '';

  if (!courtId || !paymentMethodId) {
    throw new AppError('court_id dan payment_method_id wajib diisi', 400);
  }

  const targetDay = parseUtcDayNumber(bookingDate);
  if (targetDay === null) {
    throw new AppError('Format booking_date tidak valid. Gunakan format YYYY-MM-DD', 400);
  }

  if (!Number.isInteger(durationHours) || durationHours < 1 || durationHours > 14) {
    throw new AppError('duration_hours harus berupa bilangan bulat antara 1 hingga 14 jam', 400);
  }

  if (customerName.length < 2 || customerName.length > 120) {
    throw new AppError('Nama pemesan harus terdiri dari 2 hingga 120 karakter', 400);
  }

  if (!normalizedPhone) {
    throw new AppError(
      'Format nomor WhatsApp pemesan tidak valid. Gunakan format 08xx atau +628xx',
      400
    );
  }

  const wibNow = getWibNow(nowDate);
  const todayDay = parseUtcDayNumber(wibNow.dateString);
  const daysAhead = targetDay - todayDay;

  if (daysAhead < 0) {
    throw new AppError('Tanggal pemesanan tidak boleh berada di masa lalu', 422);
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const rawMaxDays = await bookingRepository.getVenueConfigValue(
      conn,
      'booking_max_days_ahead'
    );
    const parsedMaxDays = Number.parseInt(rawMaxDays || '', 10);
    const maxDaysAhead =
      Number.isInteger(parsedMaxDays) && parsedMaxDays > 0
        ? parsedMaxDays
        : DEFAULT_MAX_DAYS_AHEAD;

    if (daysAhead > maxDaysAhead) {
      throw new AppError(`Tanggal pemesanan maksimal ${maxDaysAhead} hari ke depan`, 422);
    }

    // 1. Kunci baris lapangan agar pemesanan konkuren pada lapangan yang sama berjalan berurutan
    const court = await bookingRepository.findCourtForUpdate(conn, courtId);
    if (!court) {
      throw new AppError('Lapangan tidak ditemukan', 404);
    }

    if (court.operational_status === 'Pemeliharaan') {
      throw new AppError(
        'Lapangan sedang dalam status Pemeliharaan dan tidak dapat dipesan',
        422
      );
    }

    // 2. Validasi slot mulai dan jam operasional tutup lapangan
    const activeSlot = await bookingRepository.findActiveTimeSlot(conn, startSlotTime);
    if (!activeSlot) {
      throw new AppError('Slot waktu mulai tidak valid atau tidak tersedia', 400);
    }

    const startHour = Number(startSlotTime.split(':')[0]);
    const closeHour = Number(String(court.close_hour).split(':')[0]);
    if (startHour + durationHours > closeHour) {
      throw new AppError(
        `Durasi pemesanan melewati jam tutup operasional lapangan (${court.close_hour})`,
        422
      );
    }

    if (daysAhead === 0 && startHour * 60 <= wibNow.totalMinutes) {
      throw new AppError('Slot waktu yang dipilih sudah lewat untuk hari ini', 422);
    }

    // 3. Validasi metode pembayaran aktif
    const paymentMethod = await bookingRepository.findActivePaymentMethodById(
      conn,
      paymentMethodId
    );
    if (!paymentMethod) {
      throw new AppError('Metode pembayaran tidak ditemukan atau sedang tidak aktif', 400);
    }

    // 4. Batalkan booking pending yang sudah kedaluwarsa sebelum mengecek bentrok
    await bookingRepository.expireOverdueBookings(conn);

    // 5. Kunci dan periksa bentrok jadwal terhadap seluruh booking aktif pada tanggal yang sama
    const blockingBookings = await bookingRepository.findBlockingBookingsForUpdate(
      conn,
      courtId,
      bookingDate
    );

    const occupiedSlotSet = new Set();
    for (const existing of blockingBookings) {
      const slots = expandSlotHours(existing.start_slot_time, Number(existing.duration_hours));
      for (const slot of slots) {
        occupiedSlotSet.add(slot);
      }
    }

    const requestedSlots = expandSlotHours(startSlotTime, durationHours);
    const conflictingSlots = requestedSlots.filter((slot) => occupiedSlotSet.has(slot));
    if (conflictingSlots.length > 0) {
      throw new AppError('Slot sudah terisi, silakan pilih jam lain', 409, {
        conflicting_slots: conflictingSlots,
      });
    }

    // 6. Kalkulasi total biaya secara otoritatif dari tarif database (larangan keras agent.md)
    const hourlyRateSnapshot = Number(court.hourly_rate);
    const totalAmount = hourlyRateSnapshot * durationHours;

    // 7. Buat ID unik AB-YYYYMMDD-XXX dan simpan booking baru
    const compactDate = bookingDate.replace(/-/g, '');
    const existingIds = await bookingRepository.findBookingIdsByPrefixForUpdate(
      conn,
      `AB-${compactDate}-%`
    );
    const bookingId = generateNextBookingId(bookingDate, existingIds);

    const rawExpiryMinutes = await bookingRepository.getVenueConfigValue(
      conn,
      'payment_expiry_minutes'
    );
    const parsedExpiry = Number.parseInt(rawExpiryMinutes || '', 10);
    const expiryMinutes =
      Number.isInteger(parsedExpiry) && parsedExpiry > 0
        ? parsedExpiry
        : DEFAULT_EXPIRY_MINUTES;

    const insertedBooking = await bookingRepository.insertBooking(conn, {
      id: bookingId,
      user_id: user.id,
      court_id: court.id,
      court_name_snapshot: court.court_name,
      sport_type_snapshot: court.sport_type,
      booking_date: bookingDate,
      start_slot_time: startSlotTime,
      duration_hours: durationHours,
      hourly_rate_snapshot: hourlyRateSnapshot,
      total_amount: totalAmount,
      customer_name: customerName,
      customer_phone: normalizedPhone,
      payment_method_id: paymentMethod.id,
      va_number: generateSimulatedVaNumber(paymentMethod.id, normalizedPhone),
      expiry_minutes: expiryMinutes,
    });

    await conn.commit();
    return formatBooking(insertedBooking);
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

/**
 * Mengambil riwayat pemesanan terpaginasi dengan isolasi data per pengguna untuk Pelanggan.
 */
export async function listBookings(user, query = {}) {
  await bookingRepository.expireOverdueBookings();

  let bookingStatus;
  if (query.booking_status !== undefined && query.booking_status !== '') {
    if (!VALID_BOOKING_STATUSES.includes(query.booking_status)) {
      throw new AppError(
        'Parameter booking_status harus berupa Terkonfirmasi, Menunggu Pembayaran, atau Dibatalkan',
        400
      );
    }
    bookingStatus = query.booking_status;
  }

  const page = query.page !== undefined ? Number.parseInt(query.page, 10) : 1;
  const limit = query.limit !== undefined ? Number.parseInt(query.limit, 10) : 10;

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError('Parameter page harus berupa bilangan bulat minimal 1', 400);
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError('Parameter limit harus berupa bilangan bulat antara 1 hingga 100', 400);
  }

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const offset = (page - 1) * limit;

  // Pelanggan hanya boleh melihat pemesanannya sendiri; Admin melihat seluruh data
  const userIdFilter = user.user_role === 'Admin' ? null : user.id;

  const { rows, total } = await bookingRepository.findBookings({
    userId: userIdFilter,
    bookingStatus,
    search,
    limit,
    offset,
  });

  return {
    bookings: rows.map(formatBooking),
    meta: {
      total,
      page,
      limit,
      total_pages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

/**
 * Mengambil detail satu pemesanan (hanya pemilik atau Admin).
 */
export async function getBookingDetail(user, bookingId) {
  await bookingRepository.expireOverdueBookings();

  const booking = await bookingRepository.findBookingById(bookingId);
  if (!booking) {
    throw new AppError('Pemesanan tidak ditemukan', 404);
  }

  assertBookingAccess(user, booking);
  return formatBooking(booking);
}

/**
 * Membatalkan pemesanan dalam transaksi SQL.
 * Pelanggan hanya boleh membatalkan booking miliknya yang masih berstatus 'Menunggu Pembayaran'.
 */
export async function cancelBooking(user, bookingId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const booking = await bookingRepository.findBookingByIdForUpdate(conn, bookingId);
    if (!booking) {
      throw new AppError('Pemesanan tidak ditemukan', 404);
    }

    assertBookingAccess(user, booking);

    if (booking.booking_status === 'Dibatalkan') {
      throw new AppError('Pemesanan sudah berstatus Dibatalkan', 422);
    }

    if (booking.booking_status === 'Menunggu Pembayaran' && Number(booking.is_expired) === 1) {
      const expired = await bookingRepository.markBookingPaymentFailed(conn, bookingId);
      await conn.commit();
      return formatBooking(expired);
    }

    if (user.user_role !== 'Admin' && booking.booking_status !== 'Menunggu Pembayaran') {
      throw new AppError(
        'Pelanggan hanya dapat membatalkan pemesanan yang berstatus Menunggu Pembayaran',
        422
      );
    }

    const cancelled = await bookingRepository.markBookingCancelled(conn, bookingId);
    await conn.commit();
    return formatBooking(cancelled);
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

/**
 * Menyimulasikan pembayaran sukses atau gagal (bukan payment gateway nyata).
 */
export async function simulatePayment(user, bookingId, payload) {
  const action = payload.action;
  if (!VALID_SIMULATION_ACTIONS.includes(action)) {
    throw new AppError('Nilai action simulasi harus berupa success atau failure', 400);
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const booking = await bookingRepository.findBookingByIdForUpdate(conn, bookingId);
    if (!booking) {
      throw new AppError('Pemesanan tidak ditemukan', 404);
    }

    assertBookingAccess(user, booking);

    if (booking.booking_status !== 'Menunggu Pembayaran') {
      throw new AppError(
        'Simulasi pembayaran hanya dapat dilakukan pada pemesanan berstatus Menunggu Pembayaran',
        422
      );
    }

    if (Number(booking.is_expired) === 1) {
      await bookingRepository.markBookingPaymentFailed(conn, bookingId);
      await conn.commit();
      throw new AppError(
        'Batas waktu pembayaran telah berakhir, pemesanan otomatis dibatalkan',
        422
      );
    }

    const updated =
      action === 'success'
        ? await bookingRepository.markBookingPaid(conn, bookingId)
        : await bookingRepository.markBookingPaymentFailed(conn, bookingId);

    await conn.commit();

    return {
      action,
      result: {
        id: updated.id,
        payment_status: updated.payment_status,
        booking_status: updated.booking_status,
        paid_at: formatNullableDateTime(updated.paid_at),
      },
    };
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

/**
 * Mengambil data E-Tiket Digital Pass jika pemesanan sudah Terkonfirmasi dan lunas.
 */
export async function getBookingTicket(user, bookingId) {
  await bookingRepository.expireOverdueBookings();

  const booking = await bookingRepository.findBookingById(bookingId);
  if (!booking) {
    throw new AppError('Pemesanan tidak ditemukan', 404);
  }

  assertBookingAccess(user, booking);

  if (booking.booking_status !== 'Terkonfirmasi' || booking.payment_status !== 'Berhasil') {
    throw new AppError(
      'E-Tiket hanya tersedia untuk pemesanan yang sudah Terkonfirmasi dan lunas',
      422
    );
  }

  const venueName =
    (await bookingRepository.getVenueConfigValue(pool, 'venue_name')) || 'Arena Panggulaan';

  return {
    booking_id: booking.id,
    ticket_ref: `${booking.id}-PASS`,
    venue_name: venueName,
    court_name: booking.court_name_snapshot,
    sport_type: booking.sport_type_snapshot,
    booking_date: formatDateOnly(booking.booking_date),
    start_slot_time: booking.start_slot_time,
    duration_hours: Number(booking.duration_hours),
    customer_name: booking.customer_name,
    payment_method_id: booking.payment_method_id,
    total_amount: Number(booking.total_amount),
    booking_status: booking.booking_status,
    payment_status: booking.payment_status,
  };
}

/**
 * Mengonfirmasi pembayaran tunai di kasir GOR oleh Admin di dalam transaksi SQL (FOR UPDATE).
 */
export async function confirmCashierPayment(bookingId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const booking = await bookingRepository.findBookingByIdForUpdate(conn, bookingId);
    if (!booking) {
      throw new AppError('Pemesanan tidak ditemukan', 404);
    }

    if (booking.booking_status === 'Terkonfirmasi' && booking.payment_status === 'Berhasil') {
      throw new AppError('Pemesanan sudah berstatus Terkonfirmasi dan lunas', 422);
    }

    if (booking.booking_status !== 'Menunggu Pembayaran') {
      throw new AppError(
        'Konfirmasi kasir hanya dapat dilakukan pada pemesanan berstatus Menunggu Pembayaran',
        422
      );
    }

    if (Number(booking.is_expired) === 1) {
      await bookingRepository.markBookingPaymentFailed(conn, bookingId);
      await conn.commit();
      throw new AppError(
        'Batas waktu pembayaran telah berakhir, pemesanan otomatis dibatalkan',
        422
      );
    }

    const updated = await bookingRepository.markBookingPaid(conn, bookingId);
    await conn.commit();
    return formatBooking(updated);
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
