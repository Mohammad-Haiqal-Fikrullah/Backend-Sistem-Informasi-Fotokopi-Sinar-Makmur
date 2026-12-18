import * as authService from '../services/authService.js';
import * as bookingService from '../services/bookingService.js';
import * as courtService from '../services/courtService.js';
import * as reportService from '../services/reportService.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * Handler PATCH /api/v1/admin/courts/:id/price
 */
export async function updateCourtPrice(req, res, next) {
  try {
    const updatedCourt = await courtService.updateCourtPrice(req.params.id, req.body);
    return sendSuccess(res, 200, 'Tarif lapangan berhasil diperbarui', updatedCourt, null);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler PATCH /api/v1/admin/courts/:id/status
 */
export async function updateCourtStatus(req, res, next) {
  try {
    const updatedCourt = await courtService.updateCourtStatus(req.params.id, req.body);
    return sendSuccess(
      res,
      200,
      'Status operasional lapangan berhasil diperbarui',
      updatedCourt,
      null
    );
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler PATCH /api/v1/admin/bookings/:id/cashier-confirm
 */
export async function confirmCashierPayment(req, res, next) {
  try {
    const updatedBooking = await bookingService.confirmCashierPayment(req.params.id);
    return sendSuccess(
      res,
      200,
      'Pembayaran kasir berhasil dikonfirmasi',
      updatedBooking,
      null
    );
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler GET /api/v1/admin/users
 */
export async function listUsers(req, res, next) {
  try {
    const users = await authService.listUsers(req.query);
    return sendSuccess(
      res,
      200,
      'Daftar pengguna berhasil diambil',
      users,
      { total: users.length }
    );
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler POST /api/v1/admin/users
 */
export async function createUser(req, res, next) {
  try {
    const user = await authService.createManagedUser(req.body);
    return sendSuccess(res, 201, 'Akun pengguna berhasil dibuat', user, null);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler PATCH /api/v1/admin/users/:id/role
 */
export async function updateUserRole(req, res, next) {
  try {
    const updated = await authService.updateUserRole(req.user.id, req.params.id, req.body);
    return sendSuccess(res, 200, 'Role pengguna berhasil diperbarui', updated, null);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler DELETE /api/v1/admin/users/:id
 */
export async function deleteUser(req, res, next) {
  try {
    const result = await authService.deleteUser(req.user.id, req.params.id);
    return sendSuccess(res, 200, 'Akun pengguna berhasil dihapus', result, null);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler GET /api/v1/admin/reports
 */
export async function getReports(req, res, next) {
  try {
    const report = await reportService.getTransactionReport(req.query);
    return sendSuccess(res, 200, 'Laporan transaksi berhasil diambil', report, null);
  } catch (error) {
    return next(error);
  }
}

/**
 * Handler GET /api/v1/admin/reports/export
 */
export async function exportReportsCsv(req, res, next) {
  try {
    const csvContent = await reportService.exportTransactionReportCsv(req.query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="laporan-transaksi-arenabook.csv"'
    );
    return res.status(200).send(Buffer.from(csvContent, 'utf8'));
  } catch (error) {
    return next(error);
  }
}
