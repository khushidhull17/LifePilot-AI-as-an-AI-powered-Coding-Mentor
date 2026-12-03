import { Router } from 'express';
import {
  razorpayWebhook,
  stripeWebhook,
} from '../controllers/billingWebhookController.js';

const router = Router();

// These routes are mounted in app.js before express.json(), with a raw body
// parser, because signature verification requires the exact received bytes.
router.post('/razorpay', razorpayWebhook);
router.post('/stripe', stripeWebhook);

export default router;
