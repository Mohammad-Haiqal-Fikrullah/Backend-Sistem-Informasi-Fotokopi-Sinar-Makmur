import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import AppError from '../utils/appError.js';

/**
 * Mengekstrak Bearer token dari header Authorization.
 * @param {import('express').Request} req
 * @returns {string|null}
 */
function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') {
    return null;
  }

  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return null;
  }

  return token.trim();
}

/**
 * Middleware wajib autentikasi JWT.
 * Menolak permintaan tanpa token atau dengan token tidak valid/kedaluwarsa (401).
 */
export function authenticateToken(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return next(new AppError('Token autentikasi diperlukan', 401));
  }

  try {
    const decoded = jwt.verify(token, env.jwt.secret);
    req.user = {
      id: decoded.id || decoded.sub,
      user_role: decoded.user_role,
      email: decoded.email,
    };
    return next();
  } catch {
    return next(new AppError('Token tidak valid atau telah kedaluwarsa', 401));
  }
}

/**
 * Middleware autentikasi opsional.
 * Jika token valid disertakan, req.user diisi; jika tidak ada/tidak valid, tetap lanjut sebagai tamu.
 */
export function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.jwt.secret);
    req.user = {
      id: decoded.id || decoded.sub,
      user_role: decoded.user_role,
      email: decoded.email,
    };
  } catch {
    req.user = null;
  }

  return next();
}

/**
 * Middleware otorisasi khusus Admin (RBAC).
 * Wajib dipasang setelah authenticateToken; mengembalikan 403 jika role bukan Admin.
 */
export function requireAdmin(req, _res, next) {
  if (!req.user) {
    return next(new AppError('Autentikasi diperlukan', 401));
  }

  if (req.user.user_role !== 'Admin') {
    return next(
      new AppError('Akses ditolak. Endpoint ini hanya dapat diakses oleh Admin.', 403)
    );
  }

  return next();
}
