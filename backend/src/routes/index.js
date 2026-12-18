import { Router } from 'express';
import adminRoutes from './adminRoutes.js';
import authRoutes from './authRoutes.js';
import bookingRoutes from './bookingRoutes.js';
import courtRoutes from './courtRoutes.js';
import healthRoutes from './healthRoutes.js';

const router = Router();

// Pasang modul health check di bawah /api/v1/health
router.use('/health', healthRoutes);

// Pasang modul autentikasi di bawah /api/v1/auth
router.use('/auth', authRoutes);

// Pasang modul lapangan, jadwal, dan metode bayar di bawah /api/v1
router.use('/', courtRoutes);

// Pasang modul pemesanan, simulasi pembayaran, dan e-tiket di bawah /api/v1/bookings
router.use('/bookings', bookingRoutes);

// Pasang modul admin (dilindungi authenticateToken + requireAdmin)
router.use('/admin', adminRoutes);

export default router;
