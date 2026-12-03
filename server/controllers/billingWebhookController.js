import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import {
  processRazorpayWebhook,
  processStripeWebhook,
} from '../services/billingService.js';

const readRawBody = (req) => {
  if (!Buffer.isBuffer(req.body)) {
    throw new ApiError(
      400,
      'Webhook body must be read as raw JSON before parsing.',
      'INVALID_WEBHOOK_BODY'
    );
  }
  return req.body.toString('utf8');
};

export const razorpayWebhook = asyncHandler(async (req, res) => {
  const rawBody = readRawBody(req);
  const result = await processRazorpayWebhook(
    rawBody,
    req.get('x-razorpay-signature'),
    req.get('x-razorpay-event-id')
  );
  res.json({ received: true, ...result });
});

export const stripeWebhook = asyncHandler(async (req, res) => {
  const rawBody = readRawBody(req);
  const result = await processStripeWebhook(rawBody, req.get('stripe-signature'));
  res.json({ received: true, ...result });
});
