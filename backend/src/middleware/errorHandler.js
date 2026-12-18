import env from '../config/env.js';
import { sendError } from '../utils/apiResponse.js';

/**
 * Menangani rute API yang tidak terdaftar dengan status 404.
 */
export function notFoundHandler(req, res) {
  return sendError(
    res,
    404,
    `Rute ${req.method} ${req.originalUrl} tidak ditemukan`,
    null,
    null
  );
}

/**
 * Global error handler untuk seluruh exception sinkron/asinkron di Express.
 */
export function errorHandler(err, req, res, _next) {
  // Tangani payload JSON tidak valid dari middleware express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, 400, 'Format JSON pada request body tidak valid', null, null);
  }

  // Tangani error operasional (AppError) yang sengaja dilempar oleh service/middleware
  if (err?.isOperational) {
    return sendError(
      res,
      err.statusCode || 500,
      err.message,
      err.data ?? null,
      err.meta ?? null
    );
  }

  // Tangani duplikasi unique constraint dari MySQL jika lolos ke handler global
  if (err?.code === 'ER_DUP_ENTRY') {
    return sendError(res, 409, 'Data sudah terdaftar di sistem', null, null);
  }

  // Catat error tak terduga di log server tanpa membocorkan detail sensitif ke klien produksi
  console.error('[ErrorHandler]', err);

  const message =
    env.nodeEnv === 'production'
      ? 'Terjadi kesalahan internal pada server'
      : err?.message || 'Terjadi kesalahan internal pada server';

  return sendError(res, err?.statusCode || 500, message, null, null);
}
