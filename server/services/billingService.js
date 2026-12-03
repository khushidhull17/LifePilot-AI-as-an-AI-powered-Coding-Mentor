import crypto from 'node:crypto';
import { DEFAULT_PLANS, TOKEN_ACTION_LABELS } from '../config/billing.js';
import { env, isWebhookConfigured } from '../config/env.js';
import { hasPermission, PERMISSIONS } from '../config/permissions.js';
import { AuditLog } from '../models/AuditLog.js';
import { Payment } from '../models/Payment.js';
import { Plan } from '../models/Plan.js';
import { Subscription } from '../models/Subscription.js';
import { TokenTransaction } from '../models/TokenTransaction.js';
import { User } from '../models/User.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import { ApiError } from '../utils/ApiError.js';
import {
  cancelRazorpaySubscription,
  cancelStripeSubscription,
  cancelStripeSubscriptionImmediately,
  createRazorpayOrderCheckout,
  createRazorpaySubscriptionCheckout,
  createStripeOrderCheckout,
  createStripeSubscriptionCheckout,
  fetchRazorpayPayment,
  fetchStripeInvoice,
  fetchStripeSession,
  getGatewayStatus,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhook,
  verifyStripeWebhook,
} from './paymentGateway.js';

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MONTH_MS = 31 * 24 * 60 * 60 * 1000;

const addInterval = (date, interval) => {
  const next = new Date(date);
  if (interval === 'annual') {
    next.setUTCFullYear(next.getUTCFullYear() + 1);
  } else {
    next.setUTCMonth(next.getUTCMonth() + 1);
  }
  return next;
};

const fromUnix = (seconds) => {
  const value = Number(seconds);
  return Number.isFinite(value) && value > 0 ? new Date(value * 1000) : null;
};

const planSnapshot = (plan) => ({
  name: plan.name,
  slug: plan.slug,
  kind: plan.kind,
  interval: plan.interval,
  price: plan.price,
  currency: plan.currency,
  tokens: plan.tokens,
  isFree: plan.kind === 'subscription' && plan.price === 0 && Boolean(plan.isDefaultFree),
});

const publicSubscription = (subscription) => ({
  _id: subscription._id,
  planId: subscription.planId,
  plan: subscription.planSnapshot,
  status: subscription.status,
  provider: subscription.provider,
  cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
  currentPeriodStart: subscription.currentPeriodStart,
  currentPeriodEnd: subscription.currentPeriodEnd,
  tokenBalance: subscription.tokenBalance,
  tokensUsedTotal: subscription.tokensUsedTotal,
  tokensGrantedTotal: subscription.tokensGrantedTotal,
  lastPaymentAt: subscription.lastPaymentAt,
  providerManaged: subscription.provider !== 'none' && Boolean(subscription.providerSubscriptionId),
});

const publicTransaction = (item) => ({
  _id: item._id,
  type: item.type,
  amount: item.amount,
  balanceAfter: item.balanceAfter,
  actionKey: item.actionKey,
  description: item.description,
  createdAt: item.createdAt,
});

const publicPayment = (item) => ({
  _id: item._id,
  plan: item.planSnapshot,
  provider: item.provider,
  status: item.status,
  amount: item.amount,
  currency: item.currency,
  tokensGranted: item.tokensGranted,
  paidAt: item.paidAt,
  createdAt: item.createdAt,
});

function assertPermission(actor, permission) {
  if (!hasPermission(actor, permission)) {
    throw new ApiError(403, 'You do not have permission to manage billing.', 'PERMISSION_DENIED');
  }
}

async function recordBillingAudit(actor, action, targetUser, details, req) {
  await AuditLog.create({
    actorId: actor._id,
    actorEmail: actor.email,
    action,
    targetId: targetUser?._id || null,
    targetEmail: targetUser?.email || '',
    details,
    ip: req.ip || '',
    userAgent: (req.get('user-agent') || '').slice(0, 300),
  });
}

/* ------------------------------ Plan seeding ----------------------------- */

export async function ensureBillingDefaults() {
  for (const spec of DEFAULT_PLANS) {
    try {
      await Plan.updateOne({ slug: spec.slug }, { $setOnInsert: spec }, { upsert: true });
    } catch (error) {
      // A parallel process may have won the upsert race; the unique slug index
      // then reports a duplicate, which is safe to ignore.
      if (error?.code !== 11000) throw error;
    }
  }
}

async function getDefaultFreePlan() {
  let plan = await Plan.findOne({ isDefaultFree: true, isActive: true });
  if (plan) return plan;

  await ensureBillingDefaults();
  plan = await Plan.findOne({ isDefaultFree: true, isActive: true });
  if (!plan) {
    throw new ApiError(
      503,
      'No free plan is configured. Ask a superadmin to activate one.',
      'FREE_PLAN_MISSING'
    );
  }
  return plan;
}

/* ---------------------------- Subscription ------------------------------ */

async function refreshSubscription(subscription) {
  const now = new Date();
  if (!['active', 'cancelled'].includes(subscription.status)) return subscription;
  if (subscription.currentPeriodEnd > now) return subscription;

  if (subscription.planSnapshot.isFree) {
    const plan = await Plan.findById(subscription.planId);
    if (!plan || !plan.isActive || !plan.isDefaultFree) {
      subscription.status = 'expired';
      await subscription.save();
      return subscription;
    }

    const tokens = plan.tokens;
    const updated = await Subscription.findOneAndUpdate(
      { _id: subscription._id, currentPeriodEnd: subscription.currentPeriodEnd },
      {
        $set: {
          status: 'active',
          currentPeriodStart: now,
          currentPeriodEnd: addInterval(now, 'monthly'),
          planSnapshot: planSnapshot(plan),
        },
        // Add the new allowance instead of replacing the balance so unused
        // tokens and separately purchased token packs are never wiped.
        $inc: { tokenBalance: tokens, tokensGrantedTotal: tokens },
      },
      { new: true }
    );

    if (updated) {
      await TokenTransaction.create({
        userId: updated.userId,
        subscriptionId: updated._id,
        type: 'grant',
        amount: tokens,
        balanceAfter: updated.tokenBalance,
        description: 'Monthly free-plan token allowance',
        metadata: { planSlug: plan.slug },
      });
      return updated;
    }

    return (await Subscription.findById(subscription._id)) || subscription;
  }

  subscription.status = 'expired';
  await subscription.save();
  return subscription;
}

export async function ensureSubscription(userId) {
  let subscription = await Subscription.findOne({ userId });
  if (subscription) return refreshSubscription(subscription);

  const freePlan = await getDefaultFreePlan();
  const now = new Date();
  let created = false;

  try {
    subscription = await Subscription.create({
      userId,
      planId: freePlan._id,
      planSnapshot: planSnapshot(freePlan),
      status: 'active',
      provider: 'none',
      currentPeriodStart: now,
      currentPeriodEnd: addInterval(now, 'monthly'),
      tokenBalance: freePlan.tokens,
      tokensGrantedTotal: freePlan.tokens,
    });
    created = true;
  } catch (error) {
    if (error?.code !== 11000) throw error;
    subscription = await Subscription.findOne({ userId });
  }

  if (created && subscription) {
    await TokenTransaction.create({
      userId,
      subscriptionId: subscription._id,
      type: 'grant',
      amount: freePlan.tokens,
      balanceAfter: freePlan.tokens,
      description: 'Starter plan welcome tokens',
      metadata: { planSlug: freePlan.slug },
    });
  }

  if (!subscription) {
    throw new ApiError(500, 'Could not create a subscription for this account.', 'SUBSCRIPTION_ERROR');
  }

  return subscription;
}

/* ------------------------------- Catalog -------------------------------- */

export async function getPublicCatalog() {
  let plans = await Plan.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 });
  if (!plans.length) {
    await ensureBillingDefaults();
    plans = await Plan.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 });
  }
  return {
    plans: plans.map((plan) => plan.toPublicJSON()),
    gateways: getGatewayStatus(),
    currency: env.billingCurrency,
    tokenCosts: env.tokenCosts,
    tokenActions: Object.entries(env.tokenCosts).map(([key, cost]) => ({
      key,
      cost,
      label: TOKEN_ACTION_LABELS[key] || key,
    })),
  };
}

export async function getBillingSummary(user) {
  const subscription = await ensureSubscription(user._id);
  const [transactions, payments, usage] = await Promise.all([
    TokenTransaction.find({ userId: user._id }).sort({ createdAt: -1 }).limit(25),
    Payment.find({ userId: user._id }).sort({ createdAt: -1 }).limit(10),
    TokenTransaction.aggregate([
      {
        $match: {
          userId: user._id,
          type: 'usage',
          createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        },
      },
      { $group: { _id: '$actionKey', tokens: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
  ]);

  const catalog = await getPublicCatalog();
  const usageByAction = usage.map((item) => ({
    actionKey: item._id || 'other',
    label: TOKEN_ACTION_LABELS[item._id] || item._id || 'Other',
    tokens: Math.abs(item.tokens),
    count: item.count,
  }));

  return {
    subscription: publicSubscription(subscription),
    plans: catalog.plans,
    gateways: catalog.gateways,
    tokenCosts: catalog.tokenCosts,
    tokenActions: catalog.tokenActions,
    usageByAction,
    transactions: transactions.map(publicTransaction),
    payments: payments.map(publicPayment),
    demoAccount: Boolean(user.isDemo),
    internalAccount: user.role !== 'user',
  };
}

/* ------------------------------- Tokens --------------------------------- */

export async function spendTokens(user, actionKey) {
  const cost = Number(env.tokenCosts[actionKey] || 0);
  if (cost <= 0) return null;

  // Demo accounts exist so visitors can explore without a payment flow, and
  // administrators are internal accounts. Neither consumes learner tokens.
  if (user.isDemo || user.role !== 'user') {
    return { skipped: true, amount: 0, actionKey };
  }

  const subscription = await ensureSubscription(user._id);

  if (subscription.status !== 'active') {
    throw new ApiError(
      402,
      'Your plan has ended. Choose a plan to keep using AI features.',
      'SUBSCRIPTION_INACTIVE',
      { status: subscription.status, upgradeUrl: '/billing' }
    );
  }

  const updated = await Subscription.findOneAndUpdate(
    {
      _id: subscription._id,
      status: 'active',
      tokenBalance: { $gte: cost },
    },
    { $inc: { tokenBalance: -cost, tokensUsedTotal: cost } },
    { new: true }
  );

  if (!updated) {
    const current = await Subscription.findById(subscription._id);
    throw new ApiError(
      402,
      `You need ${cost} token${cost === 1 ? '' : 's'} for this action, but only ${
        current?.tokenBalance || 0
      } remain. Top up or upgrade in Billing.`,
      'TOKEN_LIMIT_REACHED',
      {
        required: cost,
        balance: current?.tokenBalance || 0,
        actionKey,
        upgradeUrl: '/billing',
      }
    );
  }

  let transaction;
  try {
    transaction = await TokenTransaction.create({
      userId: user._id,
      subscriptionId: subscription._id,
      type: 'usage',
      amount: -cost,
      balanceAfter: updated.tokenBalance,
      actionKey,
      description: TOKEN_ACTION_LABELS[actionKey] || 'AI action',
      metadata: { cost },
    });
  } catch (error) {
    await Subscription.updateOne(
      { _id: subscription._id },
      { $inc: { tokenBalance: cost, tokensUsedTotal: -cost } }
    );
    throw error;
  }

  return {
    skipped: false,
    subscriptionId: subscription._id.toString(),
    transactionId: transaction._id,
    amount: cost,
    actionKey,
    balance: updated.tokenBalance,
  };
}

export async function refundTokens(charge) {
  if (!charge || charge.skipped || !charge.transactionId || charge.amount <= 0) return null;

  // Claim the usage row before crediting. A double "finish" event or a retry
  // can therefore never refund twice.
  const usage = await TokenTransaction.findOneAndUpdate(
    { _id: charge.transactionId, 'metadata.refundedAt': { $exists: false } },
    { $set: { 'metadata.refundedAt': new Date() } }
  );
  if (!usage) return null;

  const updated = await Subscription.findOneAndUpdate(
    { _id: charge.subscriptionId },
    { $inc: { tokenBalance: charge.amount, tokensUsedTotal: -charge.amount } },
    { new: true }
  );

  if (!updated) return null;

  await TokenTransaction.create({
    userId: usage.userId,
    subscriptionId: usage.subscriptionId,
    type: 'refund',
    amount: charge.amount,
    balanceAfter: updated.tokenBalance,
    actionKey: charge.actionKey,
    description: 'Automatic refund after a failed AI request',
    metadata: { usageTransactionId: usage._id },
  });

  return { balance: updated.tokenBalance };
}

/* ------------------------------- Checkout -------------------------------- */

async function attachProviderSubscription(userId, provider, { subscriptionId, customerId = '' }) {
  if (!subscriptionId) return;
  await ensureSubscription(userId);
  await Subscription.updateOne(
    { userId },
    {
      $set: {
        provider,
        providerSubscriptionId: subscriptionId,
        ...(customerId ? { providerCustomerId: customerId } : {}),
      },
    }
  );
}

export async function createCheckout(user, { planId, gateway }) {
  if (user.isDemo) {
    throw new ApiError(
      409,
      'Demo accounts cannot make payments. Create a free account to subscribe.',
      'DEMO_ACCOUNT_PROTECTED'
    );
  }
  if (!['razorpay', 'stripe'].includes(gateway)) {
    throw new ApiError(422, 'Choose Razorpay or Stripe to continue.', 'INVALID_GATEWAY');
  }
  if (!getGatewayStatus()[gateway]) {
    throw new ApiError(
      503,
      `${gateway === 'razorpay' ? 'Razorpay' : 'Stripe'} is not configured on this server yet.`,
      'PAYMENTS_NOT_CONFIGURED'
    );
  }

  const plan = await Plan.findOne({ _id: planId, isActive: true });
  if (!plan) {
    throw new ApiError(404, 'This plan is not available.', 'PLAN_NOT_FOUND');
  }
  if (plan.kind === 'subscription' && plan.price === 0) {
    throw new ApiError(409, 'The free plan does not need a checkout.', 'FREE_PLAN');
  }
  if (plan.price <= 0 || plan.tokens <= 0) {
    throw new ApiError(409, 'This plan is not configured for checkout yet.', 'PLAN_NOT_PRICED');
  }

  if (plan.kind === 'subscription') {
    const current = await ensureSubscription(user._id);

    if (
      current.status === 'active' &&
      current.planSnapshot.kind === 'subscription' &&
      current.planId.toString() === plan._id.toString()
    ) {
      throw new ApiError(409, 'You are already on this plan.', 'PLAN_ALREADY_ACTIVE');
    }

    // A second recurring checkout would leave the first gateway subscription
    // charging in the background. Require an explicit cancellation first, even
    // when the previous charge is past due and could still be retried.
    if (
      ['active', 'past_due'].includes(current.status) &&
      current.provider !== 'none' &&
      current.providerSubscriptionId
    ) {
      throw new ApiError(
        409,
        'You already have a paid subscription. Cancel it before choosing a different plan.',
        'SUBSCRIPTION_ALREADY_ACTIVE'
      );
    }
  }

  const payment = await Payment.create({
    userId: user._id,
    planId: plan._id,
    planSnapshot: {
      name: plan.name,
      slug: plan.slug,
      kind: plan.kind,
      interval: plan.interval,
    },
    provider: gateway,
    amount: plan.price,
    currency: plan.currency,
  });

  try {
    const checkout =
      plan.kind === 'token_pack'
        ? gateway === 'razorpay'
          ? await createRazorpayOrderCheckout({ plan, user, payment })
          : await createStripeOrderCheckout({ plan, user, payment })
        : gateway === 'razorpay'
          ? await createRazorpaySubscriptionCheckout({ plan, user, payment })
          : await createStripeSubscriptionCheckout({ plan, user, payment });

    await Payment.updateOne(
      { _id: payment._id },
      {
        $set: {
          providerOrderId: checkout.orderId || '',
          providerSubscriptionId: checkout.subscriptionId || '',
          providerSessionId: checkout.sessionId || '',
        },
      }
    );

    // Razorpay tells us the subscription id before the first charge. Storing
    // it now means an early webhook can find this learner's local record.
    if (checkout.subscriptionId) {
      await attachProviderSubscription(user._id, gateway, {
        subscriptionId: checkout.subscriptionId,
      });
    }

    return checkout;
  } catch (error) {
    await Payment.updateOne(
      { _id: payment._id },
      {
        $set: {
          status: 'failed',
          failureReason: String(error.message || 'Checkout failed').slice(0, 300),
        },
      }
    );
    throw error;
  }
}

/* --------------------------- Fulfilment core ----------------------------- */

async function applyEntitlement(payment, { periodStart, periodEnd } = {}) {
  const plan = await Plan.findById(payment.planId);
  if (!plan) {
    throw new ApiError(409, 'The purchased plan no longer exists.', 'PLAN_NOT_FOUND');
  }

  const subscription = await ensureSubscription(payment.userId);
  const now = new Date();

  if (plan.kind === 'token_pack') {
    const updated = await Subscription.findOneAndUpdate(
      { _id: subscription._id },
      {
        $inc: { tokenBalance: plan.tokens, tokensGrantedTotal: plan.tokens },
      },
      { new: true }
    );

    await TokenTransaction.create({
      userId: payment.userId,
      subscriptionId: subscription._id,
      type: 'purchase',
      amount: plan.tokens,
      balanceAfter: updated.tokenBalance,
      description: `${plan.name} token pack`,
      metadata: { paymentId: payment._id.toString(), planSlug: plan.slug },
    });

    await Payment.updateOne({ _id: payment._id }, { $set: { tokensGranted: plan.tokens } });
    return { subscription: updated, plan, tokensGranted: plan.tokens };
  }

  const start = periodStart || now;
  const end = periodEnd || addInterval(start, plan.interval);
  const snapshot = planSnapshot(plan);

  const updated = await Subscription.findOneAndUpdate(
    { _id: subscription._id },
    {
      $set: {
        planId: plan._id,
        planSnapshot: snapshot,
        status: 'active',
        provider: payment.provider,
        providerCustomerId: payment.providerCustomerId || subscription.providerCustomerId || '',
        providerSubscriptionId:
          payment.providerSubscriptionId || subscription.providerSubscriptionId || '',
        providerPlanId:
          plan.providerPlanIds?.[payment.provider] || subscription.providerPlanId || '',
        currentPeriodStart: start,
        currentPeriodEnd: end,
        cancelAtPeriodEnd: false,
        lastPaymentAt: now,
      },
      $inc: { tokenBalance: plan.tokens, tokensGrantedTotal: plan.tokens },
    },
    { new: true }
  );

  await TokenTransaction.create({
    userId: payment.userId,
    subscriptionId: subscription._id,
    type: 'grant',
    amount: plan.tokens,
    balanceAfter: updated.tokenBalance,
    description: `${plan.name} plan activated`,
    metadata: {
      paymentId: payment._id.toString(),
      planSlug: plan.slug,
      periodEnd: end,
    },
  });

  await Payment.updateOne({ _id: payment._id }, { $set: { tokensGranted: plan.tokens } });
  return { subscription: updated, plan, tokensGranted: plan.tokens };
}

/**
 * Atomically claims a payment and applies its entitlement. If the claim was
 * already made, the function returns without granting tokens a second time.
 */
async function fulfilPayment(payment, providerFields = {}, periodInfo = {}) {
  const now = new Date();
  const claimed = await Payment.findOneAndUpdate(
    { _id: payment._id, grantedAt: null },
    {
      $set: {
        grantedAt: now,
        status: 'paid',
        paidAt: now,
        ...Object.fromEntries(
          Object.entries(providerFields).filter(([, value]) => value !== undefined && value !== '')
        ),
      },
    },
    { new: true }
  );

  if (!claimed) {
    return { alreadyProcessed: true, payment: await Payment.findById(payment._id) };
  }

  try {
    const result = await applyEntitlement(claimed, periodInfo);
    return { ...result, payment: claimed };
  } catch (error) {
    await Payment.updateOne(
      { _id: claimed._id },
      { $set: { grantedAt: null, status: 'created', paidAt: null } }
    );
    throw error;
  }
}

async function findOrCreateRenewalPayment(subscription, plan, data) {
  if (data.preferredPaymentId) {
    const preferred = await Payment.findById(data.preferredPaymentId).catch(() => null);
    if (preferred) return preferred;
  }
  if (data.providerPaymentId) {
    const existing = await Payment.findOne({
      provider: data.provider,
      providerPaymentId: data.providerPaymentId,
    });
    if (existing) return existing;
  }
  if (data.providerInvoiceId) {
    const existing = await Payment.findOne({
      provider: data.provider,
      providerInvoiceId: data.providerInvoiceId,
    });
    if (existing) return existing;
  }

  const initial = await Payment.findOne({
    provider: data.provider,
    providerSubscriptionId: data.providerSubscriptionId,
    status: 'created',
    grantedAt: null,
  }).sort({ createdAt: 1 });

  if (initial) {
    if (data.providerInvoiceId) {
      await Payment.updateOne(
        { _id: initial._id },
        { $set: { providerInvoiceId: data.providerInvoiceId } }
      );
      initial.providerInvoiceId = data.providerInvoiceId;
    }
    return initial;
  }

  return Payment.create({
    userId: subscription.userId,
    planId: plan._id,
    planSnapshot: {
      name: plan.name,
      slug: plan.slug,
      kind: plan.kind,
      interval: plan.interval,
    },
    provider: data.provider,
    amount: data.amount ?? plan.price,
    currency: data.currency || plan.currency,
    ...(data.providerPaymentId ? { providerPaymentId: data.providerPaymentId } : {}),
    providerInvoiceId: data.providerInvoiceId || '',
    providerSubscriptionId: data.providerSubscriptionId || '',
    providerCustomerId: data.providerCustomerId || '',
  });
}

/* ------------------------------- Confirm --------------------------------- */

export async function confirmCheckout(user, payload) {
  const payment = await Payment.findOne({ _id: payload.paymentId, userId: user._id });
  if (!payment) {
    throw new ApiError(404, 'Payment attempt not found.', 'PAYMENT_NOT_FOUND');
  }
  if (payment.grantedAt || payment.status === 'paid') {
    const subscription = await ensureSubscription(user._id);
    return { alreadyProcessed: true, payment: publicPayment(payment), subscription: publicSubscription(subscription) };
  }

  if (payment.provider === 'razorpay') {
    const {
      razorpayPaymentId,
      razorpayOrderId,
      razorpaySubscriptionId,
      razorpaySignature,
    } = payload;

    if (!razorpayPaymentId || !razorpaySignature) {
      throw new ApiError(422, 'Razorpay payment details are incomplete.', 'PAYMENT_DETAILS_MISSING');
    }

    const signatureValid = verifyRazorpayCheckoutSignature({
      paymentId: razorpayPaymentId,
      orderId: razorpayOrderId || payment.providerOrderId,
      subscriptionId: razorpaySubscriptionId || payment.providerSubscriptionId,
      signature: razorpaySignature,
    });

    if (!signatureValid) {
      throw new ApiError(400, 'Payment signature verification failed.', 'INVALID_PAYMENT_SIGNATURE');
    }

    const providerPayment = await fetchRazorpayPayment(razorpayPaymentId);
    if (!providerPayment || Number(providerPayment.amount) < payment.amount) {
      throw new ApiError(409, 'The paid amount does not match this plan.', 'PAYMENT_AMOUNT_MISMATCH');
    }
    if (providerPayment.currency !== payment.currency) {
      throw new ApiError(409, 'The payment currency does not match this plan.', 'PAYMENT_CURRENCY_MISMATCH');
    }
    if (providerPayment.status !== 'captured') {
      throw new ApiError(409, 'The payment is still processing. Refresh billing in a moment.', 'PAYMENT_PENDING');
    }

    const result = await fulfilPayment(
      payment,
      {
        providerPaymentId: razorpayPaymentId,
        providerOrderId: razorpayOrderId || payment.providerOrderId,
        providerSubscriptionId: razorpaySubscriptionId || payment.providerSubscriptionId,
        providerCustomerId: providerPayment.customer_id || '',
      }
    );

    const subscription = await ensureSubscription(user._id);
    return {
      alreadyProcessed: Boolean(result.alreadyProcessed),
      tokensGranted: result.tokensGranted || 0,
      payment: publicPayment(result.payment),
      subscription: publicSubscription(subscription),
    };
  }

  if (payment.provider === 'stripe') {
    if (!payment.providerSessionId) {
      throw new ApiError(409, 'Stripe checkout session is missing.', 'PAYMENT_SESSION_MISSING');
    }

    const session = await fetchStripeSession(payment.providerSessionId, { expandInvoice: true });
    if (session.client_reference_id !== payment._id.toString()) {
      throw new ApiError(409, 'This checkout does not belong to your account.', 'PAYMENT_OWNERSHIP_MISMATCH');
    }

    if (payment.planSnapshot.kind === 'token_pack') {
      if (session.payment_status !== 'paid') {
        throw new ApiError(409, 'The payment is still processing. Refresh billing in a moment.', 'PAYMENT_PENDING');
      }
      const result = await fulfilPayment(payment, {
        providerPaymentId: session.payment_intent || '',
        providerSessionId: session.id,
        providerCustomerId: session.customer || '',
      });
      const subscription = await ensureSubscription(user._id);
      return {
        alreadyProcessed: Boolean(result.alreadyProcessed),
        tokensGranted: result.tokensGranted || 0,
        payment: publicPayment(result.payment),
        subscription: publicSubscription(subscription),
      };
    }

    const invoice =
      typeof session.invoice === 'string'
        ? await fetchStripeInvoice(session.invoice)
        : session.invoice;
    if (!invoice || invoice.status !== 'paid') {
      throw new ApiError(409, 'The subscription is being activated. Refresh billing in a moment.', 'PAYMENT_PENDING');
    }

    if (session.subscription) {
      await attachProviderSubscription(user._id, 'stripe', {
        subscriptionId: session.subscription,
        customerId: session.customer || '',
      });
    }

    const result = await applyStripeInvoice(invoice, {
      subscriptionId: invoice.subscription,
      customerId: invoice.customer,
    });
    if (!result.handled) {
      throw new ApiError(
        409,
        'We could not match this payment yet. Refresh billing in a moment.',
        'PAYMENT_PENDING'
      );
    }
    const subscription = await ensureSubscription(user._id);
    return {
      alreadyProcessed: Boolean(result.alreadyProcessed),
      tokensGranted: result.tokensGranted || 0,
      payment: publicPayment(result.payment || payment),
      subscription: publicSubscription(subscription),
    };
  }

  throw new ApiError(400, 'Unknown payment provider.', 'INVALID_GATEWAY');
}

export async function cancelMySubscription(user) {
  const subscription = await ensureSubscription(user._id);
  if (subscription.planSnapshot.isFree || subscription.planSnapshot.price === 0) {
    throw new ApiError(409, 'The free plan does not need cancellation.', 'FREE_PLAN');
  }
  if (subscription.status !== 'active') {
    throw new ApiError(409, 'This subscription is not active.', 'SUBSCRIPTION_NOT_ACTIVE');
  }
  if (subscription.cancelAtPeriodEnd) {
    return publicSubscription(subscription);
  }

  if (subscription.provider === 'razorpay' && subscription.providerSubscriptionId) {
    await cancelRazorpaySubscription(subscription.providerSubscriptionId);
  } else if (subscription.provider === 'stripe' && subscription.providerSubscriptionId) {
    await cancelStripeSubscription(subscription.providerSubscriptionId);
  } else {
    throw new ApiError(
      409,
      'This plan was assigned manually. Ask a superadmin to change it.',
      'MANUAL_SUBSCRIPTION'
    );
  }

  subscription.cancelAtPeriodEnd = true;
  await subscription.save();
  return publicSubscription(subscription);
}

/**
 * Moves a learner back to the default free plan. This is only allowed when no
 * live gateway subscription is attached, so a paid provider charge can never
 * continue in the background.
 */
export async function selectFreePlan(user) {
  if (user.isDemo) {
    throw new ApiError(
      409,
      'Demo accounts cannot change their billing plan.',
      'DEMO_ACCOUNT_PROTECTED'
    );
  }

  const subscription = await ensureSubscription(user._id);
  if (subscription.status === 'active' && subscription.planSnapshot.isFree) {
    return publicSubscription(subscription);
  }

  const providerStillLive =
    subscription.provider !== 'none' && Boolean(subscription.providerSubscriptionId);

  if (providerStillLive) {
    if (subscription.status === 'active') {
      throw new ApiError(
        409,
        'Cancel your paid subscription before moving to the free plan.',
        'SUBSCRIPTION_ALREADY_ACTIVE'
      );
    }

    // A past-due subscription can still be retried by the gateway. Cancel it
    // immediately before clearing the provider link so no charge can land
    // after the learner has moved back to the free plan.
    if (subscription.provider === 'razorpay') {
      await cancelRazorpaySubscription(subscription.providerSubscriptionId, {
        atCycleEnd: false,
      });
    } else if (subscription.provider === 'stripe') {
      await cancelStripeSubscriptionImmediately(subscription.providerSubscriptionId);
    }
  }

  const freePlan = await getDefaultFreePlan();
  const now = new Date();
  const updated = await Subscription.findOneAndUpdate(
    { _id: subscription._id },
    {
      $set: {
        planId: freePlan._id,
        planSnapshot: planSnapshot(freePlan),
        status: 'active',
        provider: 'none',
        providerCustomerId: '',
        providerSubscriptionId: '',
        providerPlanId: '',
        cancelAtPeriodEnd: false,
        currentPeriodStart: now,
        currentPeriodEnd: addInterval(now, 'monthly'),
      },
      $inc: { tokenBalance: freePlan.tokens, tokensGrantedTotal: freePlan.tokens },
    },
    { new: true }
  );

  await TokenTransaction.create({
    userId: user._id,
    subscriptionId: subscription._id,
    type: 'grant',
    amount: freePlan.tokens,
    balanceAfter: updated.tokenBalance,
    description: `${freePlan.name} plan activated`,
    metadata: { planSlug: freePlan.slug, action: 'free_plan_selected' },
  });

  return publicSubscription(updated);
}

/* ------------------------------- Webhooks -------------------------------- */

const payloadHash = (raw) => crypto.createHash('sha256').update(raw).digest('hex');

async function beginWebhook(provider, eventId, type, raw) {
  const existing = await WebhookEvent.findOne({ provider, eventId });
  if (existing) {
    if (['processed', 'ignored'].includes(existing.status)) {
      return { duplicate: true, event: existing };
    }
    if (existing.status === 'processing' && Date.now() - existing.updatedAt.getTime() < 5 * 60 * 1000) {
      return { duplicate: true, event: existing };
    }
    existing.status = 'processing';
    existing.type = type;
    existing.error = '';
    await existing.save();
    return { duplicate: false, event: existing };
  }

  const event = await WebhookEvent.create({
    provider,
    eventId,
    type,
    payloadHash: payloadHash(raw),
  });
  return { duplicate: false, event };
}

async function finishWebhook(event, status, error = '') {
  event.status = status;
  event.error = String(error || '').slice(0, 500);
  event.processedAt = new Date();
  await event.save();
}

const webhookResponse = (result = {}) => ({
  received: true,
  handled: Boolean(result.handled),
  ...(result.alreadyProcessed ? { alreadyProcessed: true } : {}),
  ...(result.pendingInvoice ? { pendingInvoice: true } : {}),
  ...(result.reason ? { reason: String(result.reason).slice(0, 200) } : {}),
});

async function applyRazorpayPayment(paymentEntity, subscriptionEntity = null) {
  const notes = paymentEntity.notes || subscriptionEntity?.notes || {};
  let payment = null;

  // Subscription notes are copied onto recurring payments by Razorpay. The
  // note's paymentId therefore points at the *first* checkout for every later
  // renewal as well. Only reuse that record when it is still unfulfilled or
  // when the provider payment id matches; otherwise fall through and create a
  // distinct renewal record.
  if (notes.paymentId) {
    const candidate = await Payment.findById(notes.paymentId).catch(() => null);
    if (
      candidate &&
      (!candidate.grantedAt || candidate.providerPaymentId === paymentEntity.id)
    ) {
      payment = candidate;
    }
  }
  if (!payment && paymentEntity.id) {
    payment = await Payment.findOne({ provider: 'razorpay', providerPaymentId: paymentEntity.id });
  }
  if (!payment && paymentEntity.order_id) {
    payment = await Payment.findOne({ provider: 'razorpay', providerOrderId: paymentEntity.order_id });
  }
  if (!payment && subscriptionEntity?.id) {
    const subscription = await Subscription.findOne({
      provider: 'razorpay',
      providerSubscriptionId: subscriptionEntity.id,
    });
    if (subscription) {
      const plan = await Plan.findById(subscription.planId);
      if (plan) {
        payment = await findOrCreateRenewalPayment(subscription, plan, {
          provider: 'razorpay',
          providerPaymentId: paymentEntity.id,
          providerSubscriptionId: subscriptionEntity.id,
          providerCustomerId: paymentEntity.customer_id || '',
          amount: paymentEntity.amount,
          currency: paymentEntity.currency,
        });
      }
    }
  }

  if (!payment) return { handled: false, reason: 'No matching payment record.' };
  if (payment.grantedAt) return { handled: true, alreadyProcessed: true };
  if (paymentEntity.status && paymentEntity.status !== 'captured') {
    return { handled: false, reason: `Ignored payment status: ${paymentEntity.status}` };
  }
  if (paymentEntity.amount && Number(paymentEntity.amount) < payment.amount) {
    throw new ApiError(
      409,
      'The provider payment amount is lower than the plan amount.',
      'PAYMENT_AMOUNT_MISMATCH'
    );
  }
  if (paymentEntity.currency && paymentEntity.currency !== payment.currency) {
    throw new ApiError(
      409,
      'The provider payment currency does not match the plan.',
      'PAYMENT_CURRENCY_MISMATCH'
    );
  }

  const periodInfo = {};
  if (subscriptionEntity?.current_end) {
    periodInfo.periodEnd = fromUnix(subscriptionEntity.current_end);
    periodInfo.periodStart = fromUnix(subscriptionEntity.current_start) || undefined;
  }

  await fulfilPayment(
    payment,
    {
      providerPaymentId: paymentEntity.id || payment.providerPaymentId,
      providerSubscriptionId: subscriptionEntity?.id || payment.providerSubscriptionId,
      providerCustomerId: paymentEntity.customer_id || payment.providerCustomerId,
    },
    periodInfo
  );

  if (subscriptionEntity?.id) {
    await Subscription.updateOne(
      { provider: 'razorpay', providerSubscriptionId: subscriptionEntity.id },
      {
        $set: {
          status: 'active',
          ...(periodInfo.periodEnd ? { currentPeriodEnd: periodInfo.periodEnd } : {}),
          ...(periodInfo.periodStart ? { currentPeriodStart: periodInfo.periodStart } : {}),
        },
      }
    );
  }

  return { handled: true };
}

async function applyStripeInvoice(invoice, { subscriptionId, customerId } = {}) {
  const subId = subscriptionId || invoice.subscription;
  const metadata =
    invoice.subscription_details?.metadata ||
    invoice.parent?.subscription_details?.metadata ||
    invoice.metadata ||
    {};

  const billingReason = invoice.billing_reason || '';
  const isInitialInvoice = billingReason === 'subscription_create';
  if (billingReason && !['subscription_create', 'subscription_cycle'].includes(billingReason)) {
    return { handled: true, skipped: true, reason: `Ignored invoice reason: ${billingReason}` };
  }

  let subscription = await Subscription.findOne({
    provider: 'stripe',
    providerSubscriptionId: subId,
  });

  // Stripe does not guarantee webhook ordering. If invoice.paid arrives before
  // checkout.session.completed, the invoice metadata still points at the
  // checkout attempt, which lets us attach the provider id here.
  let preferredPaymentId = metadata.paymentId || '';
  if (!subscription) {
    let checkoutPayment = preferredPaymentId
      ? await Payment.findById(preferredPaymentId).catch(() => null)
      : null;
    if (!checkoutPayment) {
      checkoutPayment = await Payment.findOne({
        provider: 'stripe',
        providerSubscriptionId: subId,
      });
    }
    if (checkoutPayment?.userId) {
      await attachProviderSubscription(checkoutPayment.userId, 'stripe', {
        subscriptionId: subId,
        customerId: customerId || invoice.customer || '',
      });
      preferredPaymentId = checkoutPayment._id.toString();
      subscription = await Subscription.findOne({
        provider: 'stripe',
        providerSubscriptionId: subId,
      });
    }
  }

  if (!subscription) return { handled: false, reason: 'No matching subscription.' };

  const plan = await Plan.findById(subscription.planId);
  if (!plan) return { handled: false, reason: 'Plan no longer exists.' };

  // Validate against the terms the learner actually signed up for. The
  // subscription snapshot is frozen at activation, so later catalog edits do
  // not break recurring invoices. The initial invoice uses the checkout
  // Payment amount, which was written from the server-side plan price.
  const initialPayment =
    isInitialInvoice && preferredPaymentId
      ? await Payment.findById(preferredPaymentId).catch(() => null)
      : null;
  const snapshotPrice = Number(subscription.planSnapshot.price || 0);
  const expectedAmount =
    initialPayment?.amount || (snapshotPrice > 0 ? snapshotPrice : plan.price);
  const expectedCurrency =
    initialPayment?.currency ||
    subscription.planSnapshot.currency ||
    plan.currency;

  if (Number(invoice.amount_paid || 0) < expectedAmount) {
    throw new ApiError(
      409,
      'The provider invoice amount is lower than the plan amount.',
      'PAYMENT_AMOUNT_MISMATCH'
    );
  }
  if (
    invoice.currency &&
    String(invoice.currency).toUpperCase() !== expectedCurrency
  ) {
    throw new ApiError(
      409,
      'The provider invoice currency does not match the plan.',
      'PAYMENT_CURRENCY_MISMATCH'
    );
  }

  const payment = await findOrCreateRenewalPayment(subscription, plan, {
    provider: 'stripe',
    // Only the first invoice belongs to the checkout Payment attempt. Reusing
    // it on later cycles would see `grantedAt` set and skip the renewal grant.
    preferredPaymentId: isInitialInvoice ? preferredPaymentId : '',
    providerInvoiceId: invoice.id,
    providerPaymentId: invoice.payment_intent || invoice.charge || '',
    providerSubscriptionId: subId,
    providerCustomerId: customerId || invoice.customer || '',
    amount: invoice.amount_paid,
    currency: String(invoice.currency || plan.currency).toUpperCase(),
  });

  if (payment.grantedAt) {
    return { handled: true, alreadyProcessed: true, payment };
  }

  const periodEnd = fromUnix(invoice.period_end) || fromUnix(invoice.lines?.data?.[0]?.period?.end);
  const periodStart = fromUnix(invoice.period_start) || fromUnix(invoice.lines?.data?.[0]?.period?.start);
  const result = await fulfilPayment(
    payment,
    {
      providerInvoiceId: invoice.id,
      providerPaymentId: invoice.payment_intent || invoice.charge || payment.providerPaymentId,
      providerSubscriptionId: subId,
      providerCustomerId: customerId || invoice.customer || '',
    },
    { periodStart: periodStart || undefined, periodEnd: periodEnd || undefined }
  );

  await Subscription.updateOne(
    { _id: subscription._id },
    {
      $set: {
        status: 'active',
        lastPaymentAt: new Date(),
        ...(periodEnd ? { currentPeriodEnd: periodEnd } : {}),
        ...(periodStart ? { currentPeriodStart: periodStart } : {}),
      },
    }
  );

  return { handled: true, ...result };
}

export async function processRazorpayWebhook(rawBody, signature, headerEventId) {
  verifyRazorpayWebhook(rawBody, signature);

  let eventPayload;
  try {
    eventPayload = JSON.parse(rawBody);
  } catch {
    throw new ApiError(400, 'Invalid Razorpay webhook payload.', 'INVALID_WEBHOOK_PAYLOAD');
  }

  const type = eventPayload.event || '';
  const eventId =
    headerEventId ||
    eventPayload.id ||
    crypto.createHash('sha256').update(rawBody).digest('hex');
  const { duplicate, event } = await beginWebhook('razorpay', eventId, type, rawBody);
  if (duplicate) return { received: true, duplicate: true };

  try {
    let result = { handled: false };

    if (['payment.captured', 'order.paid'].includes(type)) {
      const paymentEntity = eventPayload.payload?.payment?.entity;
      if (paymentEntity) {
        result = await applyRazorpayPayment(paymentEntity);
      }
    } else if (type === 'subscription.charged') {
      const paymentEntity = eventPayload.payload?.payment?.entity;
      const subscriptionEntity = eventPayload.payload?.subscription?.entity;
      if (paymentEntity) {
        result = await applyRazorpayPayment(paymentEntity, subscriptionEntity);
      }
    } else if (type === 'subscription.activated') {
      const entity = eventPayload.payload?.subscription?.entity;
      if (entity?.id) {
        result = await Subscription.updateOne(
          { provider: 'razorpay', providerSubscriptionId: entity.id },
          {
            $set: {
              status: 'active',
              ...(entity.current_end ? { currentPeriodEnd: fromUnix(entity.current_end) } : {}),
              ...(entity.current_start ? { currentPeriodStart: fromUnix(entity.current_start) } : {}),
            },
          }
        ).then(() => ({ handled: true }));
      }
    } else if (['subscription.cancelled', 'subscription.paused', 'subscription.halted'].includes(type)) {
      const entity = eventPayload.payload?.subscription?.entity;
      if (entity?.id) {
        const end = fromUnix(entity.current_end);
        await Subscription.updateOne(
          { provider: 'razorpay', providerSubscriptionId: entity.id },
          {
            $set: {
              cancelAtPeriodEnd: true,
              ...(end && end <= new Date() ? { status: 'expired' } : { status: 'active' }),
            },
          }
        );
        result = { handled: true };
      }
    } else if (['subscription.completed', 'subscription.expired'].includes(type)) {
      const entity = eventPayload.payload?.subscription?.entity;
      if (entity?.id) {
        await Subscription.updateOne(
          { provider: 'razorpay', providerSubscriptionId: entity.id },
          { $set: { status: 'expired' } }
        );
        result = { handled: true };
      }
    } else if (type === 'payment.failed') {
      const entity = eventPayload.payload?.payment?.entity;
      if (entity?.id) {
        await Payment.updateOne(
          { provider: 'razorpay', providerPaymentId: entity.id },
          {
            $set: {
              status: 'failed',
              failureReason: String(entity.error_description || 'Razorpay payment failed').slice(0, 300),
            },
          }
        );
        result = { handled: true };
      }
    }

    await finishWebhook(event, result.handled ? 'processed' : 'ignored', result.reason || '');
    return webhookResponse(result);
  } catch (error) {
    await finishWebhook(event, 'failed', error.message);
    throw error;
  }
}

export async function processStripeWebhook(rawBody, signature) {
  verifyStripeWebhook(rawBody, signature);

  let eventPayload;
  try {
    eventPayload = JSON.parse(rawBody);
  } catch {
    throw new ApiError(400, 'Invalid Stripe webhook payload.', 'INVALID_WEBHOOK_PAYLOAD');
  }

  const type = eventPayload.type || '';
  const eventId =
    eventPayload.id || crypto.createHash('sha256').update(rawBody).digest('hex');
  const { duplicate, event } = await beginWebhook('stripe', eventId, type, rawBody);
  if (duplicate) return { received: true, duplicate: true };

  try {
    const object = eventPayload.data?.object || {};
    let result = { handled: false };

    if (
      ['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(type)
    ) {
      const payment = await Payment.findOne({
        provider: 'stripe',
        providerSessionId: object.id,
      });

      if (payment) {
        await Payment.updateOne(
          { _id: payment._id },
          {
            $set: {
              providerSubscriptionId: object.subscription || payment.providerSubscriptionId,
              providerCustomerId: object.customer || payment.providerCustomerId,
              providerPaymentId: object.payment_intent || payment.providerPaymentId,
            },
          }
        );

        if (object.mode === 'subscription' && object.subscription) {
          await attachProviderSubscription(payment.userId, 'stripe', {
            subscriptionId: object.subscription,
            customerId: object.customer || '',
          });
        }

        if (payment.planSnapshot.kind === 'token_pack' && object.payment_status === 'paid') {
          const fresh = await Payment.findById(payment._id);
          result = await fulfilPayment(fresh, {
            providerPaymentId: object.payment_intent || '',
            providerCustomerId: object.customer || '',
          });
        } else {
          result = { handled: true, pendingInvoice: true };
        }
      }
    } else if (type === 'invoice.paid') {
      result = await applyStripeInvoice(object, {
        subscriptionId: object.subscription,
        customerId: object.customer,
      });
    } else if (type === 'invoice.payment_failed') {
      if (object.subscription) {
        await Subscription.updateOne(
          { provider: 'stripe', providerSubscriptionId: object.subscription },
          { $set: { status: 'past_due' } }
        );
      }
      result = { handled: true };
    } else if (['customer.subscription.updated', 'customer.subscription.deleted'].includes(type)) {
      if (object.id) {
        const periodEnd = fromUnix(object.current_period_end);
        const deleted = type === 'customer.subscription.deleted' || object.status === 'canceled';
        const pastDue = ['past_due', 'unpaid', 'incomplete_expired'].includes(object.status);

        await Subscription.updateOne(
          { provider: 'stripe', providerSubscriptionId: object.id },
          {
            $set: {
              ...(deleted ? { status: 'cancelled' } : {}),
              ...(pastDue ? { status: 'past_due' } : {}),
              ...(!deleted && !pastDue && object.status === 'active' ? { status: 'active' } : {}),
              cancelAtPeriodEnd: Boolean(object.cancel_at_period_end),
              ...(periodEnd ? { currentPeriodEnd: periodEnd } : {}),
            },
          }
        );
        result = { handled: true };
      }
    }

    await finishWebhook(event, result.handled ? 'processed' : 'ignored', result.reason || '');
    return webhookResponse(result);
  } catch (error) {
    await finishWebhook(event, 'failed', error.message);
    throw error;
  }
}

/* ----------------------------- Admin plans ------------------------------- */

function serialiseAdminPlan(plan, counts = {}) {
  return {
    ...plan.toPublicJSON(),
    isActive: plan.isActive,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
    providerConfigured: {
      razorpay: Boolean(plan.providerPlanIds?.razorpay),
      stripe: Boolean(plan.providerPlanIds?.stripe),
    },
    subscribers: counts.active || 0,
    totalSubscribers: counts.total || 0,
  };
}

export async function listAdminPlans(actor) {
  assertPermission(actor, PERMISSIONS.BILLING_READ);
  if (!(await Plan.exists({}))) await ensureBillingDefaults();
  const plans = await Plan.find().sort({ sortOrder: 1, createdAt: 1 });
  const grouped = await Subscription.aggregate([
    { $group: { _id: { planId: '$planId', status: '$status' }, count: { $sum: 1 } } },
  ]);

  const countsByPlan = new Map();
  grouped.forEach((row) => {
    const key = row._id.planId.toString();
    const current = countsByPlan.get(key) || { active: 0, total: 0 };
    current.total += row.count;
    if (row._id.status === 'active') current.active += row.count;
    countsByPlan.set(key, current);
  });

  return {
    plans: plans.map((plan) => serialiseAdminPlan(plan, countsByPlan.get(plan._id.toString()))),
  };
}

function normalisePlanPayload(payload, existing = null) {
  const merged = {
    name: payload.name ?? existing?.name ?? '',
    description: payload.description ?? existing?.description ?? '',
    kind: payload.kind ?? existing?.kind ?? 'subscription',
    interval: payload.interval ?? existing?.interval ?? 'monthly',
    price: payload.price ?? existing?.price ?? 0,
    currency: payload.currency ?? existing?.currency ?? env.billingCurrency,
    tokens: payload.tokens ?? existing?.tokens ?? 0,
    features: payload.features ?? existing?.features ?? [],
    isActive: payload.isActive ?? existing?.isActive ?? true,
    isDefaultFree: payload.isDefaultFree ?? existing?.isDefaultFree ?? false,
    highlight: payload.highlight ?? existing?.highlight ?? false,
    sortOrder: payload.sortOrder ?? existing?.sortOrder ?? 0,
  };

  const name = String(merged.name || '').trim();
  if (name.length < 2) {
    throw new ApiError(422, 'Plan name must be at least 2 characters.', 'INVALID_PLAN');
  }

  let interval = merged.interval;
  if (merged.kind === 'token_pack') interval = 'one_time';
  if (merged.kind === 'subscription' && !['monthly', 'annual'].includes(interval)) {
    throw new ApiError(422, 'Subscription plans must be monthly or annual.', 'INVALID_PLAN');
  }
  if (merged.kind === 'token_pack' && interval !== 'one_time') {
    throw new ApiError(422, 'Token packs must be one-time purchases.', 'INVALID_PLAN');
  }

  const price = Number(merged.price);
  const tokens = Number(merged.tokens);
  if (!Number.isInteger(price) || price < 0) {
    throw new ApiError(422, 'Price must be a whole number in the smallest currency unit.', 'INVALID_PLAN');
  }
  if (!Number.isInteger(tokens) || tokens < 0 || tokens > 1_000_000) {
    throw new ApiError(422, 'Token allowance must be a whole number between 0 and 1,000,000.', 'INVALID_PLAN');
  }
  if (merged.kind === 'token_pack' && (price <= 0 || tokens <= 0)) {
    throw new ApiError(422, 'Token packs need a positive price and token amount.', 'INVALID_PLAN');
  }

  const wantsFree = Boolean(merged.isDefaultFree);
  if (wantsFree && (merged.kind !== 'subscription' || price !== 0 || interval !== 'monthly')) {
    throw new ApiError(
      422,
      'The default free plan must be a monthly subscription with a zero price.',
      'INVALID_PLAN'
    );
  }
  if (wantsFree && merged.isActive === false) {
    throw new ApiError(422, 'The default free plan must stay active.', 'INVALID_PLAN');
  }

  const currency = String(merged.currency || env.billingCurrency).toUpperCase();
  if (!['INR', 'USD'].includes(currency)) {
    throw new ApiError(422, 'Currency must be INR or USD.', 'INVALID_PLAN');
  }

  const features = Array.isArray(merged.features)
    ? [...new Set(merged.features.map((item) => String(item).trim()).filter(Boolean))].slice(0, 12)
    : [];

  return {
    name,
    description: String(merged.description || '').trim().slice(0, 500),
    kind: merged.kind,
    interval,
    price,
    currency,
    tokens,
    features,
    isActive: Boolean(merged.isActive),
    isDefaultFree: wantsFree,
    highlight: Boolean(merged.highlight),
    sortOrder: Number.isInteger(Number(merged.sortOrder)) ? Number(merged.sortOrder) : 0,
  };
}

function slugify(value) {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70) || 'plan';
}

async function uniqueSlug(name) {
  const base = slugify(name);
  let slug = base;
  let suffix = 2;
  while (await Plan.exists({ slug })) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }
  return slug;
}

export async function createPlan(actor, payload, req) {
  assertPermission(actor, PERMISSIONS.BILLING_MANAGE);
  const data = normalisePlanPayload(payload);

  if (data.isDefaultFree) {
    await Plan.updateMany({ isDefaultFree: true }, { $set: { isDefaultFree: false } });
  }

  const plan = await Plan.create({ ...data, slug: await uniqueSlug(data.name) });
  await recordBillingAudit(actor, 'billing.plan_created', null, {
    plan: plan.name,
    slug: plan.slug,
    price: plan.price,
    currency: plan.currency,
    tokens: plan.tokens,
    interval: plan.interval,
  }, req);

  return serialiseAdminPlan(plan);
}

export async function updatePlan(actor, planId, payload, req) {
  assertPermission(actor, PERMISSIONS.BILLING_MANAGE);
  const plan = await Plan.findById(planId);
  if (!plan) throw new ApiError(404, 'Plan not found.', 'PLAN_NOT_FOUND');

  const data = normalisePlanPayload(payload, plan);
  const pricingChanged =
    plan.price !== data.price ||
    plan.currency !== data.currency ||
    plan.interval !== data.interval ||
    plan.kind !== data.kind;

  if (pricingChanged) {
    // Gateway subscriptions keep charging their original provider price. Let
    // existing learners finish on those terms and require a new plan record
    // for a price or interval change.
    const liveSubscribers = await Subscription.countDocuments({
      planId: plan._id,
      status: { $in: ['active', 'past_due'] },
      'planSnapshot.isFree': false,
    });
    if (liveSubscribers) {
      throw new ApiError(
        409,
        'Archive this plan and create a new one before changing its price or interval. Existing subscribers keep their current terms.',
        'PLAN_HAS_ACTIVE_SUBSCRIBERS'
      );
    }
  }

  if (data.isDefaultFree && !plan.isDefaultFree) {
    await Plan.updateMany({ _id: { $ne: plan._id }, isDefaultFree: true }, { $set: { isDefaultFree: false } });
  }
  if (plan.isDefaultFree && !data.isDefaultFree) {
    const otherDefault = await Plan.exists({ _id: { $ne: plan._id }, isDefaultFree: true });
    if (!otherDefault) {
      throw new ApiError(
        409,
        'Choose another default free plan before removing this one.',
        'DEFAULT_FREE_REQUIRED'
      );
    }
  }

  Object.assign(plan, data);
  if (pricingChanged) {
    plan.providerPlanIds = { razorpay: '', stripe: '' };
  }
  await plan.save();

  await recordBillingAudit(actor, 'billing.plan_updated', null, {
    plan: plan.name,
    slug: plan.slug,
    price: plan.price,
    currency: plan.currency,
    tokens: plan.tokens,
    isActive: plan.isActive,
    isDefaultFree: plan.isDefaultFree,
  }, req);

  return serialiseAdminPlan(plan);
}

export async function archivePlan(actor, planId, req) {
  assertPermission(actor, PERMISSIONS.BILLING_MANAGE);
  const plan = await Plan.findById(planId);
  if (!plan) throw new ApiError(404, 'Plan not found.', 'PLAN_NOT_FOUND');
  if (plan.isDefaultFree) {
    throw new ApiError(409, 'The default free plan cannot be archived.', 'DEFAULT_FREE_REQUIRED');
  }

  plan.isActive = false;
  await plan.save();
  await recordBillingAudit(actor, 'billing.plan_archived', null, {
    plan: plan.name,
    slug: plan.slug,
  }, req);

  return serialiseAdminPlan(plan);
}

/* -------------------------- Admin subscriptions -------------------------- */

function adminSubscriptionView(subscription) {
  const user = subscription.userId;
  const plan = subscription.planId;

  return {
    _id: subscription._id,
    user: user
      ? {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          isDemo: Boolean(user.isDemo),
        }
      : null,
    plan: subscription.planSnapshot,
    planRecord: plan
      ? {
          _id: plan._id,
          name: plan.name,
          slug: plan.slug,
          isActive: plan.isActive,
        }
      : null,
    status: subscription.status,
    provider: subscription.provider,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    tokenBalance: subscription.tokenBalance,
    tokensUsedTotal: subscription.tokensUsedTotal,
    tokensGrantedTotal: subscription.tokensGrantedTotal,
    lastPaymentAt: subscription.lastPaymentAt,
    updatedAt: subscription.updatedAt,
  };
}

export async function listAdminSubscriptions(actor, query) {
  assertPermission(actor, PERMISSIONS.BILLING_READ);
  const filter = {};
  if (query.status && query.status !== 'all') filter.status = query.status;

  const search = String(query.search || '').trim();
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    const users = await User.find({ $or: [{ name: regex }, { email: regex }] }).select('_id').limit(1000);
    filter.userId = { $in: users.map((user) => user._id) };
  }

  const total = await Subscription.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / query.limit));
  const page = Math.min(query.page, pages);

  const subscriptions = await Subscription.find(filter)
    .sort({ updatedAt: -1 })
    .skip((page - 1) * query.limit)
    .limit(query.limit)
    .populate('userId', 'name email role status isDemo')
    .populate('planId', 'name slug isActive kind interval price currency tokens');

  return {
    subscriptions: subscriptions.map(adminSubscriptionView),
    pagination: { page, pages, total, limit: query.limit },
  };
}

export async function adminAssignPlan(actor, userId, planId, req) {
  assertPermission(actor, PERMISSIONS.BILLING_MANAGE);
  const [target, plan] = await Promise.all([
    User.findById(userId),
    Plan.findById(planId),
  ]);
  if (!target) throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');
  if (target.isDemo) {
    throw new ApiError(409, 'Built-in demo accounts cannot be changed from billing.', 'DEMO_ACCOUNT_PROTECTED');
  }
  if (!plan || !plan.isActive) {
    throw new ApiError(404, 'Choose an active plan.', 'PLAN_NOT_FOUND');
  }
  if (plan.kind === 'token_pack') {
    throw new ApiError(422, 'Use the token adjustment action for token packs.', 'INVALID_PLAN');
  }

  const subscription = await ensureSubscription(target._id);

  // A manual assignment must never leave an old gateway subscription charging
  // in the background. Cancel it immediately before replacing the plan.
  if (
    subscription.provider !== 'none' &&
    subscription.providerSubscriptionId &&
    subscription.planSnapshot.kind === 'subscription' &&
    !subscription.planSnapshot.isFree
  ) {
    if (subscription.provider === 'razorpay') {
      await cancelRazorpaySubscription(subscription.providerSubscriptionId, {
        atCycleEnd: false,
      });
    } else if (subscription.provider === 'stripe') {
      await cancelStripeSubscriptionImmediately(subscription.providerSubscriptionId);
    }
  }

  const now = new Date();
  const updated = await Subscription.findOneAndUpdate(
    { _id: subscription._id },
    {
      $set: {
        planId: plan._id,
        planSnapshot: planSnapshot(plan),
        status: 'active',
        provider: 'none',
        providerCustomerId: '',
        providerSubscriptionId: '',
        providerPlanId: '',
        cancelAtPeriodEnd: false,
        currentPeriodStart: now,
        currentPeriodEnd: addInterval(now, plan.interval),
      },
      $inc: { tokenBalance: plan.tokens, tokensGrantedTotal: plan.tokens },
    },
    { new: true }
  );

  await TokenTransaction.create({
    userId: target._id,
    subscriptionId: subscription._id,
    type: 'adjustment',
    amount: plan.tokens,
    balanceAfter: updated.tokenBalance,
    description: `${plan.name} assigned by ${actor.email}`,
    actorId: actor._id,
    metadata: { planSlug: plan.slug, action: 'plan_assignment' },
  });

  await recordBillingAudit(actor, 'billing.subscription_assigned', target, {
    plan: plan.name,
    slug: plan.slug,
    tokensGranted: plan.tokens,
    periodEnd: updated.currentPeriodEnd,
  }, req);

  return {
    subscription: adminSubscriptionView(
      await Subscription.findById(updated._id)
        .populate('userId', 'name email role status isDemo')
        .populate('planId', 'name slug isActive kind interval price currency tokens')
    ),
  };
}

export async function adminAdjustTokens(actor, userId, amount, reason, req) {
  assertPermission(actor, PERMISSIONS.BILLING_MANAGE);
  const target = await User.findById(userId);
  if (!target) throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');
  if (target.isDemo) {
    throw new ApiError(409, 'Built-in demo accounts cannot be changed from billing.', 'DEMO_ACCOUNT_PROTECTED');
  }

  const delta = Number(amount);
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100_000) {
    throw new ApiError(422, 'Token adjustment must be a non-zero whole number up to 100,000.', 'INVALID_TOKEN_AMOUNT');
  }

  const subscription = await ensureSubscription(target._id);
  const filter = { _id: subscription._id };
  if (delta < 0) filter.tokenBalance = { $gte: Math.abs(delta) };

  const updated = await Subscription.findOneAndUpdate(
    filter,
    {
      $inc: {
        tokenBalance: delta,
        ...(delta > 0 ? { tokensGrantedTotal: delta } : {}),
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(
      409,
      `The balance is too low to deduct ${Math.abs(delta)} tokens.`,
      'INSUFFICIENT_TOKENS'
    );
  }

  await TokenTransaction.create({
    userId: target._id,
    subscriptionId: subscription._id,
    type: 'adjustment',
    amount: delta,
    balanceAfter: updated.tokenBalance,
    description: String(reason).trim(),
    actorId: actor._id,
    metadata: { action: 'admin_adjustment' },
  });

  await recordBillingAudit(actor, 'billing.tokens_adjusted', target, {
    amount: delta,
    reason: String(reason).trim(),
    balanceAfter: updated.tokenBalance,
  }, req);

  return {
    tokenBalance: updated.tokenBalance,
    subscription: adminSubscriptionView(
      await Subscription.findById(updated._id)
        .populate('userId', 'name email role status isDemo')
        .populate('planId', 'name slug isActive kind interval price currency tokens')
    ),
  };
}

export async function adminCancelSubscription(actor, userId, req) {
  assertPermission(actor, PERMISSIONS.BILLING_MANAGE);
  const target = await User.findById(userId);
  if (!target) throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');
  if (target.isDemo) {
    throw new ApiError(409, 'Built-in demo accounts cannot be changed from billing.', 'DEMO_ACCOUNT_PROTECTED');
  }

  const subscription = await ensureSubscription(target._id);
  if (subscription.planSnapshot.isFree) {
    throw new ApiError(409, 'The free plan cannot be cancelled. Assign a paid plan first.', 'FREE_PLAN');
  }

  if (subscription.provider === 'razorpay' && subscription.providerSubscriptionId) {
    await cancelRazorpaySubscription(subscription.providerSubscriptionId);
    subscription.cancelAtPeriodEnd = true;
  } else if (subscription.provider === 'stripe' && subscription.providerSubscriptionId) {
    await cancelStripeSubscription(subscription.providerSubscriptionId);
    subscription.cancelAtPeriodEnd = true;
  } else {
    subscription.status = 'cancelled';
    subscription.cancelAtPeriodEnd = true;
    subscription.currentPeriodEnd = new Date();
  }
  await subscription.save();

  await recordBillingAudit(actor, 'billing.subscription_cancelled', target, {
    plan: subscription.planSnapshot.name,
    provider: subscription.provider,
    immediate: subscription.provider === 'none',
  }, req);

  return {
    subscription: publicSubscription(subscription),
  };
}

export async function listAdminPayments(actor, query) {
  assertPermission(actor, PERMISSIONS.BILLING_READ);
  const total = await Payment.countDocuments();
  const pages = Math.max(1, Math.ceil(total / query.limit));
  const page = Math.min(query.page, pages);
  const payments = await Payment.find()
    .sort({ createdAt: -1 })
    .skip((page - 1) * query.limit)
    .limit(query.limit)
    .populate('userId', 'name email isDemo');

  return {
    payments: payments.map((payment) => ({
      ...publicPayment(payment),
      user: payment.userId
        ? {
            _id: payment.userId._id,
            name: payment.userId.name,
            email: payment.userId.email,
            isDemo: Boolean(payment.userId.isDemo),
          }
        : null,
      createdAt: payment.createdAt,
    })),
    pagination: { page, pages, total, limit: query.limit },
  };
}

/**
 * Used by the admin overview card. Kept separate from the public summary so
 * sensitive provider and revenue detail never reaches a learner response.
 */
export async function getBillingAdminStats(actor) {
  assertPermission(actor, PERMISSIONS.BILLING_READ);
  const [activeSubscriptions, paidSubscriptions, planCount, revenue] = await Promise.all([
    Subscription.countDocuments({ status: 'active' }),
    Subscription.countDocuments({ status: 'active', 'planSnapshot.isFree': false }),
    Plan.countDocuments({ isActive: true }),
    Payment.aggregate([
      { $match: { status: 'paid' } },
      { $group: { _id: '$currency', total: { $sum: '$amount' } } },
    ]),
  ]);

  return {
    activeSubscriptions,
    paidSubscriptions,
    planCount,
    revenue: revenue.map((row) => ({ currency: row._id, amount: row.total })),
    gateways: getGatewayStatus(),
    webhooks: {
      razorpay: isWebhookConfigured('razorpay'),
      stripe: isWebhookConfigured('stripe'),
    },
  };
}

// Kept for potential future retention jobs; not used by request handlers.
export const BILLING_RETENTION_MONTH_MS = MONTH_MS;
