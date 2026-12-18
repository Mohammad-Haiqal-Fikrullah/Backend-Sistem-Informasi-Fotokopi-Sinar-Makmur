import { Router } from 'express';
import * as bookingController from '../controllers/bookingController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { requireBodyFields } from '../middleware/validateRequest.js';

const router = Router();

// Seluruh endpoint pemesanan mewajibkan token autentikasi JWT
router.use(authenticateToken);

router.post(
  '/',
  requireBodyFields([
    'court_id',
    'booking_date',
    'start_slot_time',
    'duration_hours',
    'customer_name',
    'customer_phone',
    'payment_method_id',
  ]),
  bookingController.createBooking
);

router.get('/', bookingController.listBookings);
router.get('/:id', bookingController.getBookingById);
router.patch('/:id/cancel', bookingController.cancelBooking);
router.post(
  '/:id/simulate-payment',
  requireBodyFields(['action']),
  bookingController.simulatePayment
);
router.get('/:id/ticket', bookingController.getBookingTicket);

export default router;
