import { asyncHandler } from '../utils/asyncHandler.js';
import {
  adminAdjustTokens,
  adminAssignPlan,
  adminCancelSubscription,
  archivePlan,
  createPlan,
  getBillingAdminStats,
  listAdminPayments,
  listAdminPlans,
  listAdminSubscriptions,
  updatePlan,
} from '../services/billingService.js';

export const getStats = asyncHandler(async (req, res) => {
  res.json(await getBillingAdminStats(req.user));
});

export const getPlans = asyncHandler(async (req, res) => {
  res.json(await listAdminPlans(req.user));
});

export const createBillingPlan = asyncHandler(async (req, res) => {
  const plan = await createPlan(req.user, req.body, req);
  res.status(201).json({ plan, message: 'Plan created.' });
});

export const updateBillingPlan = asyncHandler(async (req, res) => {
  const plan = await updatePlan(req.user, req.params.planId, req.body, req);
  res.json({ plan, message: 'Plan updated.' });
});

export const archiveBillingPlan = asyncHandler(async (req, res) => {
  const plan = await archivePlan(req.user, req.params.planId, req);
  res.json({ plan, message: 'Plan archived. Existing subscribers keep their current period.' });
});

export const getSubscriptions = asyncHandler(async (req, res) => {
  res.json(await listAdminSubscriptions(req.user, req.query));
});

export const assignSubscription = asyncHandler(async (req, res) => {
  const result = await adminAssignPlan(req.user, req.params.userId, req.body.planId, req);
  res.json({ ...result, message: 'Plan assigned and tokens credited.' });
});

export const adjustSubscriptionTokens = asyncHandler(async (req, res) => {
  const result = await adminAdjustTokens(
    req.user,
    req.params.userId,
    req.body.amount,
    req.body.reason,
    req
  );
  res.json({ ...result, message: 'Token balance updated.' });
});

export const cancelSubscription = asyncHandler(async (req, res) => {
  const result = await adminCancelSubscription(req.user, req.params.userId, req);
  res.json({ ...result, message: 'Subscription cancellation recorded.' });
});

export const getPayments = asyncHandler(async (req, res) => {
  res.json(await listAdminPayments(req.user, req.query));
});
