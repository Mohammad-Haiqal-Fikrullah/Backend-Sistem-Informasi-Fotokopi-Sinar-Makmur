import { Router } from 'express';
import * as courtController from '../controllers/courtController.js';

const router = Router();

// Endpoint publik katalog lapangan, jadwal slot, dan metode pembayaran
router.get('/courts', courtController.getCourts);
router.get('/courts/:id', courtController.getCourtById);
router.get('/schedules', courtController.getSchedules);
router.get('/payment-methods', courtController.getPaymentMethods);

export default router;
