import * as authService from '../services/authService.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * Handler POST /api/v1/auth/register
 */
export async function register(req, res, next) {
  try {
    const result = await authService.registerCustomer(req.body);
    return sendSuccess(res, 201, 'Registrasi akun pelanggan berhasil', result, null);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler POST /api/v1/auth/login
 */
export async function login(req, res, next) {
  try {
    const result = await authService.loginUser(req.body);
    return sendSuccess(res, 200, 'Berhasil masuk', result, null);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler GET /api/v1/auth/me
 */
export async function getMe(req, res, next) {
  try {
    const profile = await authService.getAuthenticatedProfile(req.user.id);
    return sendSuccess(res, 200, 'Profil pengguna berhasil diambil', profile, null);
  } catch (error) {
    return next(error);
  }
}
