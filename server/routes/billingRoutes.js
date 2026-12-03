import { Router } from 'express';
import {
  cancel,
  checkout,
  chooseFreePlan,
  confirm,
  getMyBilling,
  getPlans,
} from '../controllers/billingController.js';
import { protect } from '../middleware/auth.js';
import { billingLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { billingCheckoutSchema, billingConfirmSchema } from '../utils/schemas.js';

const router = Router();

router.get('/plans', getPlans);

router.use(protect);
router.get('/me', getMyBilling);
router.post('/checkout', billingLimiter, validate({ body: billingCheckoutSchema }), checkout);
router.post('/confirm', billingLimiter, validate({ body: billingConfirmSchema }), confirm);
router.post('/cancel', billingLimiter, cancel);
router.post('/free-plan', billingLimiter, chooseFreePlan);

export default router;
