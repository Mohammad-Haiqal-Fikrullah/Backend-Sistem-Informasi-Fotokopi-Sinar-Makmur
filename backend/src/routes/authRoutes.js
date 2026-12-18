import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { requireBodyFields } from '../middleware/validateRequest.js';

const router = Router();

// POST /api/v1/auth/register
router.post(
  '/register',
  requireBodyFields(['full_name', 'email', 'phone_number', 'password']),
  authController.register
);

// POST /api/v1/auth/login
router.post(
  '/login',
  requireBodyFields(['identifier', 'password']),
  authController.login
);

// GET /api/v1/auth/me
router.get('/me', authenticateToken, authController.getMe);

export default router;
