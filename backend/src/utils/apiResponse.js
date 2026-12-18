/**
 * Mengirim respons sukses sesuai standar envelope ArenaBook API.
 * Format: { success: true, message, data, meta }
 */
export function sendSuccess(
  res,
  statusCode = 200,
  message = 'Berhasil',
  data = null,
  meta = null
) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    meta,
  });
}

/**
 * Mengirim respons error sesuai standar envelope ArenaBook API.
 * Format: { success: false, message, data, meta }
 */
export function sendError(
  res,
  statusCode = 500,
  message = 'Terjadi kesalahan pada server',
  data = null,
  meta = null
) {
  return res.status(statusCode).json({
    success: false,
    message,
    data,
    meta,
  });
}
