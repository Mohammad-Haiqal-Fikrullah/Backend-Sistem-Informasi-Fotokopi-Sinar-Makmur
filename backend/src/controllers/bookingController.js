import * as bookingService from '../services/bookingService.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * Handler POST /api/v1/bookings
 */
export async function createBooking(req, res, next) {
  try {
    const booking = await bookingService.createBooking(req.user, req.body);
    return sendSuccess(
      res,
      201,
      'Pemesanan berhasil dibuat. Selesaikan pembayaran simulasi sebelum batas waktu.',
      booking,
      { is_simulation: true }
    );
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler GET /api/v1/bookings
 */
export async function listBookings(req, res, next) {
  try {
    const { bookings, meta } = await bookingService.listBookings(req.user, req.query);
    return sendSuccess(res, 200, 'Daftar pemesanan berhasil diambil', bookings, meta);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler GET /api/v1/bookings/:id
 */
export async function getBookingById(req, res, next) {
  try {
    const booking = await bookingService.getBookingDetail(req.user, req.params.id);
    return sendSuccess(res, 200, 'Detail pemesanan berhasil diambil', booking, null);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler PATCH /api/v1/bookings/:id/cancel
 */
export async function cancelBooking(req, res, next) {
  try {
    const booking = await bookingService.cancelBooking(req.user, req.params.id);
    return sendSuccess(res, 200, 'Pemesanan berhasil dibatalkan', booking, null);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler POST /api/v1/bookings/:id/simulate-payment
 */
export async function simulatePayment(req, res, next) {
  try {
    const { action, result } = await bookingService.simulatePayment(
      req.user,
      req.params.id,
      req.body
    );

    const message =
      action === 'success'
        ? 'Simulasi pembayaran berhasil. Pemesanan terkonfirmasi.'
        : 'Simulasi pembayaran gagal. Pemesanan dibatalkan.';

    return sendSuccess(res, 200, message, result, {
      is_simulation: true,
      notice:
        'Status ini dihasilkan oleh endpoint simulasi prototipe, bukan webhook bank/payment gateway nyata.',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler GET /api/v1/bookings/:id/ticket
 */
export async function getBookingTicket(req, res, next) {
  try {
    const ticket = await bookingService.getBookingTicket(req.user, req.params.id);
    return sendSuccess(res, 200, 'E-Tiket berhasil diambil', ticket, null);
  } catch (error) {
    return next(error);
  }
}
