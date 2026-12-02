import { Router } from 'express';
import {
  demoLogin,
  login,
  me,
  register,
  superadminDemoLogin,
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../utils/schemas.js';

const router = Router();

router.post('/register', authLimiter, validate({ body: registerSchema }), register);
router.post('/login', authLimiter, validate({ body: loginSchema }), login);
router.post('/demo', authLimiter, demoLogin);
router.post('/demo/superadmin', authLimiter, superadminDemoLogin);
router.get('/me', protect, me);

export default router;
