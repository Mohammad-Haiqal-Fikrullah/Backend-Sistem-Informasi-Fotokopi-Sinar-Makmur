const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Mengembalikan tanggal (YYYY-MM-DD) dan total menit hari ini pada zona waktu WIB (UTC+7).
 * @param {Date} [referenceDate]
 */
export function getWibNow(referenceDate = new Date()) {
  const wibDate = new Date(referenceDate.getTime() + WIB_OFFSET_MS);
  const year = wibDate.getUTCFullYear();
  const month = String(wibDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(wibDate.getUTCDate()).padStart(2, '0');
  const hour = wibDate.getUTCHours();
  const minute = wibDate.getUTCMinutes();

  return {
    dateString: `${year}-${month}-${day}`,
    totalMinutes: hour * 60 + minute,
  };
}

/**
 * Memvalidasi format tanggal YYYY-MM-DD secara kalender dan mengembalikan nomor hari UTC.
 * @param {string} dateStr
 * @returns {number|null}
 */
export function parseUtcDayNumber(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return null;
  }

  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() + 1 !== month ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return Math.floor(utcDate.getTime() / 86400000);
}
