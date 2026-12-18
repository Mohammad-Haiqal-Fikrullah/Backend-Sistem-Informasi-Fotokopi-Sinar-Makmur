import * as courtService from '../services/courtService.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * Handler GET /api/v1/courts
 */
export async function getCourts(req, res, next) {
  try {
    const courts = await courtService.listCourts(req.query);
    return sendSuccess(
      res,
      200,
      'Daftar lapangan berhasil diambil',
      courts,
      { total: courts.length }
    );
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler GET /api/v1/courts/:id
 */
export async function getCourtById(req, res, next) {
  try {
    const court = await courtService.getCourtDetail(req.params.id);
    return sendSuccess(res, 200, 'Detail lapangan berhasil diambil', court, null);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler GET /api/v1/schedules
 */
export async function getSchedules(req, res, next) {
  try {
    const { schedule, meta } = await courtService.getSchedules(req.query);
    return sendSuccess(res, 200, 'Jadwal ketersediaan berhasil diambil', schedule, meta);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler GET /api/v1/payment-methods
 */
export async function getPaymentMethods(_req, res, next) {
  try {
    const methods = await courtService.listPaymentMethods();
    return sendSuccess(
      res,
      200,
      'Daftar metode pembayaran berhasil diambil',
      methods,
      { total: methods.length }
    );
  } catch (error) {
    return next(error);
  }
}
