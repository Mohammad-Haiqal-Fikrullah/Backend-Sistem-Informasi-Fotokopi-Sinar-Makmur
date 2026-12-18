import { Router } from 'express';
import * as adminController from '../controllers/adminController.js';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware.js';
import { requireBodyFields } from '../middleware/validateRequest.js';

const router = Router();

// Seluruh endpoint /api/v1/admin/* wajib melewati verifikasi JWT dan RBAC Admin
router.use(authenticateToken, requireAdmin);

// Manajemen tarif dan status lapangan (Phase 3)
router.patch(
  '/courts/:id/price',
  requireBodyFields(['hourly_rate']),
  adminController.updateCourtPrice
);
router.patch(
  '/courts/:id/status',
  requireBodyFields(['operational_status']),
  adminController.updateCourtStatus
);

// Konfirmasi pembayaran kasir (Phase 5)
router.patch('/bookings/:id/cashier-confirm', adminController.confirmCashierPayment);

// Manajemen pengguna (Phase 5)
router.get('/users', adminController.listUsers);
router.post(
  '/users',
  requireBodyFields(['full_name', 'email', 'phone_number', 'password']),
  adminController.createUser
);
router.patch(
  '/users/:id/role',
  requireBodyFields(['user_role']),
  adminController.updateUserRole
);
router.delete('/users/:id', adminController.deleteUser);

// Laporan transaksi & ekspor CSV (Phase 5)
router.get('/reports', adminController.getReports);
router.get('/reports/export', adminController.exportReportsCsv);

export default router;
