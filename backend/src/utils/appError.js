/**
 * Error operasional kustom untuk memisahkan kesalahan validasi/aturan bisnis
 * dari bug internal yang tidak terduga.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, data = null, meta = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.data = data;
    this.meta = meta;
    this.isOperational = true;

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

export default AppError;
