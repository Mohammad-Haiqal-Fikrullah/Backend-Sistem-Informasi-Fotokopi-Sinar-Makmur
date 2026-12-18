import AppError from '../utils/appError.js';

/**
 * Membuat middleware untuk memastikan field wajib pada req.body tersedia dan tidak kosong.
 *
 * @param {string[]} requiredFields Daftar nama field wajib.
 */
export function requireBodyFields(requiredFields = []) {
  return (req, _res, next) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return next(new AppError('Request body harus berupa objek JSON yang valid', 400));
    }

    const missingFields = requiredFields.filter((field) => {
      const value = req.body[field];
      if (value === undefined || value === null) {
        return true;
      }
      if (typeof value === 'string' && value.trim() === '') {
        return true;
      }
      return false;
    });

    if (missingFields.length > 0) {
      return next(
        new AppError(
          `Field wajib belum lengkap: ${missingFields.join(', ')}`,
          400,
          { missing_fields: missingFields }
        )
      );
    }

    return next();
  };
}
