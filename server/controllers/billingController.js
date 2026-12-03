import { asyncHandler } from '../utils/asyncHandler.js';
import {
  cancelMySubscription,
  confirmCheckout,
  createCheckout,
  getBillingSummary,
  getPublicCatalog,
  selectFreePlan,
} from '../services/billingService.js';

export const getPlans = asyncHandler(async (req, res) => {
  res.json(await getPublicCatalog());
});

export const getMyBilling = asyncHandler(async (req, res) => {
  res.json(await getBillingSummary(req.user));
});

export const checkout = asyncHandler(async (req, res) => {
  const checkoutData = await createCheckout(req.user, req.body);
  res.status(201).json({ checkout: checkoutData });
});

export const confirm = asyncHandler(async (req, res) => {
  const result = await confirmCheckout(req.user, req.body);
  res.json({
    ...result,
    message: result.alreadyProcessed
      ? 'This payment was already applied.'
      : 'Payment confirmed. Your plan and tokens are ready.',
  });
});

export const cancel = asyncHandler(async (req, res) => {
  const subscription = await cancelMySubscription(req.user);
  res.json({
    subscription,
    message:
      'Cancellation scheduled. You keep access to this plan until the current period ends.',
  });
});

export const chooseFreePlan = asyncHandler(async (req, res) => {
  const subscription = await selectFreePlan(req.user);
  res.json({
    subscription,
    message: 'You are now on the free Starter plan.',
  });
});
