/**
 * Menormalkan nomor WhatsApp/telepon Indonesia ke format lokal "08xxxxxxxxxx".
 * Mendukung input "08xx", "+628xx", "628xx", serta pemisah spasi/tanda hubung.
 *
 * @param {string} rawPhone Nomor telepon mentah dari client.
 * @returns {string|null} Nomor ternormalisasi jika valid, atau null jika format tidak sesuai.
 */
export function normalizePhoneNumber(rawPhone) {
  if (typeof rawPhone !== 'string') {
    return null;
  }

  let cleaned = rawPhone.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) {
    return null;
  }

  if (cleaned.startsWith('+62')) {
    cleaned = `0${cleaned.slice(3)}`;
  } else if (cleaned.startsWith('62')) {
    cleaned = `0${cleaned.slice(2)}`;
  }

  // Validasi nomor seluler Indonesia (dimulai 08, panjang 10-15 digit)
  if (!/^08\d{8,13}$/.test(cleaned)) {
    return null;
  }

  return cleaned;
}

/**
 * Memeriksa apakah string memiliki format alamat email yang valid.
 *
 * @param {string} rawEmail Email mentah dari client.
 * @returns {boolean}
 */
export function isValidEmail(rawEmail) {
  if (typeof rawEmail !== 'string') {
    return false;
  }
  const trimmed = rawEmail.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}
