import * as courtRepository from '../repositories/courtRepository.js';
import AppError from '../utils/appError.js';
import { getWibNow, parseUtcDayNumber } from '../utils/dateTime.js';

export { getWibNow };

const VALID_SPORT_TYPES = ['Futsal', 'Badminton'];
const VALID_OPERATIONAL_STATUSES = ['Tersedia', 'Pemeliharaan'];
const DEFAULT_MAX_DAYS_AHEAD = 30;

/**
 * Mengurai kolom JSON dari MySQL (bisa berupa array atau string JSON) secara aman.
 * @param {unknown} rawValue
 * @returns {string[]}
 */
function parseJsonArray(rawValue) {
  if (Array.isArray(rawValue)) {
    return rawValue;
  }
  if (typeof rawValue === 'string') {
    try {
      const parsed = JSON.parse(rawValue);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Memformat baris tabel courts ke struktur objek respons sesuai kontrak API_SPECH.md.
 */
function formatCourt(row) {
  return {
    id: row.id,
    court_name: row.court_name,
    sport_type: row.sport_type,
    hourly_rate: Number(row.hourly_rate),
    capacity_label: row.capacity_label,
    surface_material: row.surface_material,
    operational_status: row.operational_status,
    open_hour: row.open_hour,
    close_hour: row.close_hour,
    description_text: row.description_text,
    facilities: parseJsonArray(row.facilities_json),
    rules: parseJsonArray(row.rules_json),
  };
}

/**
 * Mengonversi string jam "HH:mm" menjadi total menit sejak 00:00.
 * @param {string} slotTime
 * @returns {number}
 */
function parseSlotMinutes(slotTime) {
  const [hourStr, minuteStr] = String(slotTime).split(':');
  return Number(hourStr) * 60 + Number(minuteStr || 0);
}

/**
 * Membentuk peta slot yang terisi per court_id dengan memperhitungkan duration_hours.
 */
function buildOccupiedSlotMap(bookings) {
  const occupiedMap = new Map();

  for (const booking of bookings) {
    if (!occupiedMap.has(booking.court_id)) {
      occupiedMap.set(booking.court_id, new Set());
    }

    const courtSlots = occupiedMap.get(booking.court_id);
    const startHour = Number(String(booking.start_slot_time).split(':')[0]);
    const duration = Number(booking.duration_hours) || 1;

    for (let offset = 0; offset < duration; offset += 1) {
      const occupiedHour = String(startHour + offset).padStart(2, '0');
      courtSlots.add(`${occupiedHour}:00`);
    }
  }

  return occupiedMap;
}

/**
 * Mengambil daftar lapangan Arena Panggulaan dengan filter opsional sport_type.
 */
export async function listCourts(query = {}) {
  const filters = {};

  if (query.sport_type !== undefined && query.sport_type !== '') {
    if (!VALID_SPORT_TYPES.includes(query.sport_type)) {
      throw new AppError('Parameter sport_type harus berupa Futsal atau Badminton', 400);
    }
    filters.sport_type = query.sport_type;
  }

  const rows = await courtRepository.findAllCourts(filters);
  return rows.map(formatCourt);
}

/**
 * Mengambil detail satu lapangan berdasarkan ID.
 */
export async function getCourtDetail(courtId) {
  const row = await courtRepository.findCourtById(courtId);
  if (!row) {
    throw new AppError('Lapangan tidak ditemukan', 404);
  }
  return formatCourt(row);
}

/**
 * Mengambil jadwal ketersediaan slot jam per lapangan untuk tanggal tertentu.
 */
export async function getSchedules(query = {}, nowDate = new Date()) {
  const wibNow = getWibNow(nowDate);
  const bookingDate =
    typeof query.booking_date === 'string' && query.booking_date.trim() !== ''
      ? query.booking_date.trim()
      : wibNow.dateString;

  const targetDay = parseUtcDayNumber(bookingDate);
  if (targetDay === null) {
    throw new AppError('Format booking_date tidak valid. Gunakan format YYYY-MM-DD', 400);
  }

  const todayDay = parseUtcDayNumber(wibNow.dateString);
  const daysAhead = targetDay - todayDay;

  if (daysAhead < 0) {
    throw new AppError('Tanggal jadwal tidak boleh berada di masa lalu', 422);
  }

  const rawMaxDays = await courtRepository.getVenueConfigValue('booking_max_days_ahead');
  const parsedMaxDays = Number.parseInt(rawMaxDays || '', 10);
  const maxDaysAhead =
    Number.isInteger(parsedMaxDays) && parsedMaxDays > 0
      ? parsedMaxDays
      : DEFAULT_MAX_DAYS_AHEAD;

  if (daysAhead > maxDaysAhead) {
    throw new AppError(
      `Tanggal pemesanan maksimal ${maxDaysAhead} hari ke depan`,
      422
    );
  }

  const courtFilters = {};
  if (query.sport_type !== undefined && query.sport_type !== '') {
    if (!VALID_SPORT_TYPES.includes(query.sport_type)) {
      throw new AppError('Parameter sport_type harus berupa Futsal atau Badminton', 400);
    }
    courtFilters.sport_type = query.sport_type;
  }

  if (query.court_id !== undefined && query.court_id !== '') {
    courtFilters.court_id = String(query.court_id).trim();
  }

  // Batalkan otomatis booking yang sudah kedaluwarsa sebelum membaca ketersediaan slot
  await courtRepository.expireOverdueBookings();

  const [courts, timeSlots, blockingBookings] = await Promise.all([
    courtRepository.findAllCourts(courtFilters),
    courtRepository.findActiveTimeSlots(),
    courtRepository.findBlockingBookingsByDate(bookingDate),
  ]);

  if (courtFilters.court_id && courts.length === 0) {
    throw new AppError('Lapangan tidak ditemukan', 404);
  }

  const occupiedMap = buildOccupiedSlotMap(blockingBookings);
  const isToday = daysAhead === 0;
  let totalAvailableSlots = 0;

  const scheduleCourts = courts.map((court) => {
    const occupiedSlots = occupiedMap.get(court.id) || new Set();
    const isMaintenance = court.operational_status === 'Pemeliharaan';

    const slots = timeSlots.map((slot) => {
      let slotStatus = 'Tersedia';
      let isBookable = true;

      if (isMaintenance) {
        slotStatus = 'Pemeliharaan';
        isBookable = false;
      } else if (occupiedSlots.has(slot.slot_time)) {
        slotStatus = 'Terisi';
        isBookable = false;
      } else if (isToday && parseSlotMinutes(slot.slot_time) <= wibNow.totalMinutes) {
        slotStatus = 'Lewat';
        isBookable = false;
      }

      if (isBookable) {
        totalAvailableSlots += 1;
      }

      return {
        slot_time: slot.slot_time,
        slot_status: slotStatus,
        is_bookable: isBookable,
      };
    });

    return {
      id: court.id,
      court_name: court.court_name,
      sport_type: court.sport_type,
      hourly_rate: Number(court.hourly_rate),
      operational_status: court.operational_status,
      slots,
    };
  });

  return {
    schedule: {
      booking_date: bookingDate,
      courts: scheduleCourts,
    },
    meta: {
      total_available_slots: totalAvailableSlots,
    },
  };
}

/**
 * Mengambil daftar metode pembayaran yang aktif.
 */
export async function listPaymentMethods() {
  return courtRepository.findActivePaymentMethods();
}

/**
 * Memperbarui tarif per jam lapangan (khusus Admin).
 */
export async function updateCourtPrice(courtId, payload) {
  const rate = Number(payload.hourly_rate);
  if (!Number.isInteger(rate) || rate <= 0) {
    throw new AppError('Tarif per jam harus berupa bilangan bulat positif lebih dari 0', 400);
  }

  const existing = await courtRepository.findCourtById(courtId);
  if (!existing) {
    throw new AppError('Lapangan tidak ditemukan', 404);
  }

  const updated = await courtRepository.updateCourtPrice(courtId, rate);
  return formatCourt(updated);
}

/**
 * Memperbarui status operasional lapangan (khusus Admin).
 */
export async function updateCourtStatus(courtId, payload) {
  const status = payload.operational_status;
  if (!VALID_OPERATIONAL_STATUSES.includes(status)) {
    throw new AppError(
      'Status operasional harus berupa Tersedia atau Pemeliharaan',
      400
    );
  }

  const existing = await courtRepository.findCourtById(courtId);
  if (!existing) {
    throw new AppError('Lapangan tidak ditemukan', 404);
  }

  const updated = await courtRepository.updateCourtStatus(courtId, status);
  return formatCourt(updated);
}
