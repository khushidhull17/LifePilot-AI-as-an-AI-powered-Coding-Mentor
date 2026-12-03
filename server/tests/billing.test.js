import './support.js';
import crypto from 'node:crypto';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { env } from '../config/env.js';
import { Payment } from '../models/Payment.js';
import { Subscription } from '../models/Subscription.js';
import { TokenTransaction } from '../models/TokenTransaction.js';
import {
  authHeader,
  registerUser,
  resetDatabase,
  startTestApp,
  stopTestApp,
} from './support.js';

let app;
let mongo;

before(async () => {
  const started = await startTestApp();
  app = started.app;
  mongo = started.mongo;
});

after(async () => {
  await stopTestApp(mongo);
});

beforeEach(async () => {
  await resetDatabase();
});

const rawJson = (value) => JSON.stringify(value);
const sha = (secret, payload) =>
  crypto.createHmac('sha256', secret).update(payload).digest('hex');

const stripeSignature = (raw, secret = env.stripeWebhookSecret) => {
  const timestamp = Math.floor(Date.now() / 1000);
  return `t=${timestamp},v1=${sha(secret, `${timestamp}.${raw}`)}`;
};

async function loginSuperadmin() {
  const response = await request(app).post('/api/auth/demo/superadmin');
  assert.equal(response.status, 200);
  return response.body.token;
}

async function publicPlans() {
  const response = await request(app).get('/api/billing/plans');
  assert.equal(response.status, 200);
  const bySlug = Object.fromEntries(response.body.plans.map((plan) => [plan.slug, plan]));
  return { response, bySlug };
}

async function billingMe(token) {
  const response = await request(app).get('/api/billing/me').set(authHeader(token));
  assert.equal(response.status, 200);
  return response.body;
}

async function waitForBalance(token, expected, timeoutMs = 4000) {
  const started = Date.now();
  let last;

  while (Date.now() - started < timeoutMs) {
    last = await billingMe(token);
    if (last.subscription.tokenBalance === expected) return last;
    await new Promise((resolve) => setTimeout(resolve, 60));
  }

  assert.equal(last?.subscription?.tokenBalance, expected);
  return last;
}

test('public plans expose sanitized active plans and token costs', async () => {
  const { response, bySlug } = await publicPlans();

  assert.deepEqual(Object.keys(bySlug).sort(), [
    'pro-annual',
    'pro-monthly',
    'starter-free',
    'tokens-100',
  ]);
  assert.equal(bySlug['starter-free'].price, 0);
  assert.equal(bySlug['pro-monthly'].price, 49900);
  assert.equal(bySlug['pro-annual'].tokens, 2400);
  assert.equal(bySlug['tokens-100'].kind, 'token_pack');
  assert.equal(response.body.tokenCosts.roadmap, 5);
  assert.equal(response.body.tokenCosts.mentor, 1);
  assert.equal(bySlug['pro-monthly'].providerPlanIds, undefined);
  assert.equal(response.body.razorpayKeySecret, undefined);
  assert.equal(response.body.stripeSecretKey, undefined);
  assert.equal(response.body.gateways.razorpay, true);
  assert.equal(response.body.gateways.stripe, true);
});

test('a new learner is bootstrapped onto the free plan with a token ledger grant', async () => {
  const { token } = await registerUser(app);
  const billing = await billingMe(token);

  assert.equal(billing.subscription.plan.slug, 'starter-free');
  assert.equal(billing.subscription.status, 'active');
  assert.equal(billing.subscription.tokenBalance, 20);
  assert.equal(billing.subscription.provider, 'none');
  assert.equal(billing.subscription.providerSubscriptionId, undefined);
  assert.equal(billing.transactions.length, 1);
  assert.equal(billing.transactions[0].type, 'grant');
  assert.equal(billing.transactions[0].amount, 20);

  const subscription = await Subscription.findOne({});
  assert.equal(subscription.tokenBalance, 20);
  assert.equal(await TokenTransaction.countDocuments({ userId: subscription.userId }), 1);
});

test('failed AI requests charge first, then refund automatically', async () => {
  const { token } = await registerUser(app);

  const failed = await request(app)
    .post('/api/mentor/chat')
    .set(authHeader(token))
    .send({ message: 'Explain JavaScript closures simply.' });

  assert.equal(failed.status, 503);
  assert.equal(failed.body.code, 'AI_NOT_CONFIGURED');
  assert.equal(failed.headers['x-token-balance'], '19');

  const billing = await waitForBalance(token, 20);
  const usage = billing.transactions.find((item) => item.type === 'usage');
  const refund = billing.transactions.find((item) => item.type === 'refund');

  assert.ok(usage);
  assert.equal(usage.amount, -1);
  assert.ok(refund);
  assert.equal(refund.amount, 1);

  const refundedUsage = await TokenTransaction.findOne({ type: 'usage' });
  assert.ok(refundedUsage.metadata.refundedAt);
});

test('an empty token balance blocks AI features with a clear 402', async () => {
  const { token, user } = await registerUser(app);
  await billingMe(token);
  await Subscription.updateOne({ userId: user._id }, { $set: { tokenBalance: 0 } });

  const response = await request(app)
    .post('/api/mentor/chat')
    .set(authHeader(token))
    .send({ message: 'Can you help me debug this loop?' });

  assert.equal(response.status, 402);
  assert.equal(response.body.code, 'TOKEN_LIMIT_REACHED');
  assert.equal(response.body.details.required, 1);
  assert.equal(response.body.details.balance, 0);
  assert.equal(await TokenTransaction.countDocuments({ type: 'usage' }), 0);
});

test('admins can read billing but only superadmins can change plans', async () => {
  const superadminToken = await loginSuperadmin();
  const { token: adminToken, user: adminUser } = await registerUser(app, {
    email: 'billing-admin@example.com',
  });

  const promotion = await request(app)
    .patch(`/api/admin/users/${adminUser._id}/role`)
    .set(authHeader(superadminToken))
    .send({ role: 'admin' });
  assert.equal(promotion.status, 200);

  const read = await request(app)
    .get('/api/admin/billing/plans')
    .set(authHeader(adminToken));
  assert.equal(read.status, 200);
  assert.ok(read.body.plans.length >= 4);

  const denied = await request(app)
    .post('/api/admin/billing/plans')
    .set(authHeader(adminToken))
    .send({
      name: 'Admin should not create this',
      kind: 'subscription',
      interval: 'monthly',
      price: 10000,
      currency: 'INR',
      tokens: 10,
    });
  assert.equal(denied.status, 403);
  assert.equal(denied.body.code, 'PERMISSION_DENIED');

  const created = await request(app)
    .post('/api/admin/billing/plans')
    .set(authHeader(superadminToken))
    .send({
      name: 'Team Sprint',
      description: 'A test plan created by the superadmin.',
      kind: 'subscription',
      interval: 'monthly',
      price: 99900,
      currency: 'INR',
      tokens: 500,
      features: ['500 tokens', 'Priority support'],
      isActive: true,
      isDefaultFree: false,
      highlight: true,
      sortOrder: 5,
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.plan.slug, 'team-sprint');
  assert.equal(created.body.plan.price, 99900);

  const updated = await request(app)
    .patch(`/api/admin/billing/plans/${created.body.plan._id}`)
    .set(authHeader(superadminToken))
    .send({ name: 'Team Sprint Plus', price: 89900 });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.plan.name, 'Team Sprint Plus');
  assert.equal(updated.body.plan.tokens, 500);
  assert.equal(updated.body.plan.providerConfigured.razorpay, false);

  const archived = await request(app)
    .delete(`/api/admin/billing/plans/${created.body.plan._id}`)
    .set(authHeader(superadminToken));
  assert.equal(archived.status, 200);
  assert.equal(archived.body.plan.isActive, false);

  const catalog = await publicPlans();
  assert.equal(catalog.bySlug['team-sprint'], undefined);

  const audit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(superadminToken));
  const actions = audit.body.logs.map((log) => log.action);
  assert.ok(actions.includes('billing.plan_created'));
  assert.ok(actions.includes('billing.plan_updated'));
  assert.ok(actions.includes('billing.plan_archived'));
});

test('superadmins assign plans and adjust token balances with an audit trail', async () => {
  const superadminToken = await loginSuperadmin();
  const { token, user } = await registerUser(app, { email: 'assign-me@example.com' });
  await billingMe(token);

  const { bySlug } = await publicPlans();
  const pro = bySlug['pro-monthly'];

  const assigned = await request(app)
    .post(`/api/admin/billing/subscriptions/${user._id}/plan`)
    .set(authHeader(superadminToken))
    .send({ planId: pro._id });
  assert.equal(assigned.status, 200);
  assert.equal(assigned.body.subscription.plan.slug, 'pro-monthly');
  assert.equal(assigned.body.subscription.tokenBalance, 220);

  const credited = await request(app)
    .post(`/api/admin/billing/subscriptions/${user._id}/tokens`)
    .set(authHeader(superadminToken))
    .send({ amount: 50, reason: 'Support credit for a failed lesson' });
  assert.equal(credited.status, 200);
  assert.equal(credited.body.tokenBalance, 270);

  const tooMuch = await request(app)
    .post(`/api/admin/billing/subscriptions/${user._id}/tokens`)
    .set(authHeader(superadminToken))
    .send({ amount: -100000, reason: 'This should be blocked' });
  assert.equal(tooMuch.status, 409);
  assert.equal(tooMuch.body.code, 'INSUFFICIENT_TOKENS');

  const search = await request(app)
    .get('/api/admin/billing/subscriptions')
    .query({ search: 'assign-me@example.com' })
    .set(authHeader(superadminToken));
  assert.equal(search.status, 200);
  assert.equal(search.body.subscriptions.length, 1);
  assert.equal(search.body.subscriptions[0].user.email, 'assign-me@example.com');
  assert.equal(search.body.subscriptions[0].tokenBalance, 270);

  const audit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(superadminToken));
  const actions = audit.body.logs.map((log) => log.action);
  assert.ok(actions.includes('billing.subscription_assigned'));
  assert.ok(actions.includes('billing.tokens_adjusted'));

  const demo = await request(app).post('/api/auth/demo');
  assert.equal(demo.status, 200);
  const demoAssign = await request(app)
    .post(`/api/admin/billing/subscriptions/${demo.body.user._id}/plan`)
    .set(authHeader(superadminToken))
    .send({ planId: pro._id });
  assert.equal(demoAssign.status, 409);
  assert.equal(demoAssign.body.code, 'DEMO_ACCOUNT_PROTECTED');
});

test('checkout uses server-side plan prices and rejects tampered payloads', async () => {
  const { token } = await registerUser(app);
  const { bySlug } = await publicPlans();
  const pro = bySlug['pro-monthly'];
  const free = bySlug['starter-free'];

  const extraField = await request(app)
    .post('/api/billing/checkout')
    .set(authHeader(token))
    .send({ planId: pro._id, gateway: 'stripe', price: 1 });
  assert.equal(extraField.status, 422);
  assert.equal(extraField.body.code, 'VALIDATION_ERROR');

  const unknownPlan = await request(app)
    .post('/api/billing/checkout')
    .set(authHeader(token))
    .send({ planId: '64b000000000000000000000', gateway: 'stripe' });
  assert.equal(unknownPlan.status, 404);
  assert.equal(unknownPlan.body.code, 'PLAN_NOT_FOUND');

  const freePlan = await request(app)
    .post('/api/billing/checkout')
    .set(authHeader(token))
    .send({ planId: free._id, gateway: 'stripe' });
  assert.equal(freePlan.status, 409);
  assert.equal(freePlan.body.code, 'FREE_PLAN');

  const badGateway = await request(app)
    .post('/api/billing/checkout')
    .set(authHeader(token))
    .send({ planId: pro._id, gateway: 'paypal' });
  assert.equal(badGateway.status, 422);

  const anonymous = await request(app)
    .post('/api/billing/checkout')
    .send({ planId: pro._id, gateway: 'stripe' });
  assert.equal(anonymous.status, 401);
});

test('razorpay webhooks verify signatures, grant once and resist replay', async () => {
  const { token, user } = await registerUser(app);
  await billingMe(token);
  const { bySlug } = await publicPlans();
  const pro = bySlug['pro-monthly'];

  const payment = await Payment.create({
    userId: user._id,
    planId: pro._id,
    planSnapshot: {
      name: pro.name,
      slug: pro.slug,
      kind: pro.kind,
      interval: pro.interval,
    },
    provider: 'razorpay',
    amount: pro.price,
    currency: pro.currency,
    providerOrderId: 'order_test_1',
  });

  const payload = {
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: 'pay_test_1',
          order_id: 'order_test_1',
          amount: pro.price,
          currency: 'INR',
          status: 'captured',
          notes: { paymentId: payment._id.toString() },
        },
      },
    },
  };
  const raw = rawJson(payload);
  const signature = sha(env.razorpayWebhookSecret, raw);

  const delivered = await request(app)
    .post('/api/billing/webhooks/razorpay')
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', signature)
    .set('x-razorpay-event-id', 'evt_rzp_test_1')
    .send(raw);

  assert.equal(delivered.status, 200);
  assert.equal(delivered.body.handled, true);

  const billing = await billingMe(token);
  assert.equal(billing.subscription.plan.slug, 'pro-monthly');
  assert.equal(billing.subscription.tokenBalance, 220);
  assert.ok(billing.payments.some((item) => item.status === 'paid'));

  const storedPayment = await Payment.findById(payment._id);
  assert.equal(storedPayment.status, 'paid');
  assert.ok(storedPayment.grantedAt);

  const replay = await request(app)
    .post('/api/billing/webhooks/razorpay')
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', signature)
    .set('x-razorpay-event-id', 'evt_rzp_test_1')
    .send(raw);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.duplicate, true);
  assert.equal((await billingMe(token)).subscription.tokenBalance, 220);

  const tampered = await request(app)
    .post('/api/billing/webhooks/razorpay')
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', signature)
    .set('x-razorpay-event-id', 'evt_rzp_tampered')
    .send(raw.replace(String(pro.price), '1'));
  assert.equal(tampered.status, 400);
  assert.equal(tampered.body.code, 'INVALID_WEBHOOK_SIGNATURE');
});

test('razorpay subscription renewals create a new grant even when notes reuse the first payment id', async () => {
  const { token, user } = await registerUser(app);
  await billingMe(token);
  const { bySlug } = await publicPlans();
  const pro = bySlug['pro-monthly'];

  const initial = await Payment.create({
    userId: user._id,
    planId: pro._id,
    planSnapshot: {
      name: pro.name,
      slug: pro.slug,
      kind: pro.kind,
      interval: pro.interval,
    },
    provider: 'razorpay',
    amount: pro.price,
    currency: pro.currency,
    providerOrderId: 'order_rzp_notes',
    providerSubscriptionId: 'sub_rzp_notes',
  });
  await Subscription.updateOne(
    { userId: user._id },
    { $set: { provider: 'razorpay', providerSubscriptionId: 'sub_rzp_notes' } }
  );

  const firstPayload = {
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: 'pay_rzp_notes_1',
          order_id: 'order_rzp_notes',
          amount: pro.price,
          currency: 'INR',
          status: 'captured',
          notes: { paymentId: initial._id.toString() },
        },
      },
    },
  };
  const firstRaw = rawJson(firstPayload);
  const firstDelivered = await request(app)
    .post('/api/billing/webhooks/razorpay')
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', sha(env.razorpayWebhookSecret, firstRaw))
    .set('x-razorpay-event-id', 'evt_rzp_notes_1')
    .send(firstRaw);
  assert.equal(firstDelivered.status, 200);
  assert.equal((await billingMe(token)).subscription.tokenBalance, 220);

  const nowSeconds = Math.floor(Date.now() / 1000);
  const renewalPayload = {
    event: 'subscription.charged',
    payload: {
      payment: {
        entity: {
          id: 'pay_rzp_notes_2',
          amount: pro.price,
          currency: 'INR',
          status: 'captured',
          // Razorpay copies subscription notes to every renewal payment.
          notes: { paymentId: initial._id.toString() },
        },
      },
      subscription: {
        entity: {
          id: 'sub_rzp_notes',
          current_start: nowSeconds,
          current_end: nowSeconds + 30 * 24 * 60 * 60,
          notes: { paymentId: initial._id.toString() },
        },
      },
    },
  };
  const renewalRaw = rawJson(renewalPayload);
  const renewal = await request(app)
    .post('/api/billing/webhooks/razorpay')
    .set('Content-Type', 'application/json')
    .set('x-razorpay-signature', sha(env.razorpayWebhookSecret, renewalRaw))
    .set('x-razorpay-event-id', 'evt_rzp_notes_2')
    .send(renewalRaw);

  assert.equal(renewal.status, 200);
  assert.equal(renewal.body.handled, true);
  const afterRenewal = await billingMe(token);
  assert.equal(afterRenewal.subscription.tokenBalance, 420);
  assert.equal(afterRenewal.payments.filter((item) => item.status === 'paid').length, 2);
});

test('stripe webhooks grant the first invoice and each renewal exactly once', async () => {
  const { token, user } = await registerUser(app);
  const first = await billingMe(token);
  const { bySlug } = await publicPlans();
  const pro = bySlug['pro-monthly'];

  await Subscription.updateOne(
    { userId: user._id },
    { $set: { provider: 'stripe', providerSubscriptionId: 'sub_test_1' } }
  );

  const payment = await Payment.create({
    userId: user._id,
    planId: pro._id,
    planSnapshot: {
      name: pro.name,
      slug: pro.slug,
      kind: pro.kind,
      interval: pro.interval,
    },
    provider: 'stripe',
    amount: pro.price,
    currency: pro.currency,
    providerSessionId: 'cs_test_1',
    providerSubscriptionId: 'sub_test_1',
  });

  const nowSeconds = Math.floor(Date.now() / 1000);
  const invoiceOne = {
    id: 'evt_stripe_initial',
    type: 'invoice.paid',
    data: {
      object: {
        id: 'in_test_1',
        subscription: 'sub_test_1',
        customer: 'cus_test_1',
        billing_reason: 'subscription_create',
        amount_paid: pro.price,
        currency: 'inr',
        payment_intent: 'pi_test_1',
        period_start: nowSeconds,
        period_end: nowSeconds + 30 * 24 * 60 * 60,
        subscription_details: { metadata: { paymentId: payment._id.toString() } },
      },
    },
  };

  const rawOne = rawJson(invoiceOne);
  const delivered = await request(app)
    .post('/api/billing/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('stripe-signature', stripeSignature(rawOne))
    .send(rawOne);

  assert.equal(delivered.status, 200);
  assert.equal(delivered.body.handled, true);

  const afterFirst = await billingMe(token);
  assert.equal(afterFirst.subscription.plan.slug, 'pro-monthly');
  assert.equal(afterFirst.subscription.tokenBalance, 220);
  assert.equal(afterFirst.subscription.provider, 'stripe');

  const stored = await Payment.findById(payment._id);
  assert.equal(stored.status, 'paid');
  assert.equal(stored.providerInvoiceId, 'in_test_1');

  const invoiceTwo = {
    id: 'evt_stripe_renewal',
    type: 'invoice.paid',
    data: {
      object: {
        id: 'in_test_2',
        subscription: 'sub_test_1',
        customer: 'cus_test_1',
        billing_reason: 'subscription_cycle',
        amount_paid: pro.price,
        currency: 'inr',
        payment_intent: 'pi_test_2',
        period_start: nowSeconds + 30 * 24 * 60 * 60,
        period_end: nowSeconds + 60 * 24 * 60 * 60,
        subscription_details: { metadata: { paymentId: payment._id.toString() } },
      },
    },
  };
  const rawTwo = rawJson(invoiceTwo);
  const renewal = await request(app)
    .post('/api/billing/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('stripe-signature', stripeSignature(rawTwo))
    .send(rawTwo);

  assert.equal(renewal.status, 200);
  assert.equal(renewal.body.handled, true);

  const afterRenewal = await billingMe(token);
  assert.equal(afterRenewal.subscription.tokenBalance, 420);
  assert.equal(afterRenewal.payments.filter((item) => item.status === 'paid').length, 2);

  const replay = await request(app)
    .post('/api/billing/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('stripe-signature', stripeSignature(rawTwo))
    .send(rawTwo);
  assert.equal(replay.status, 200);
  assert.equal(replay.body.duplicate, true);
  assert.equal((await billingMe(token)).subscription.tokenBalance, 420);

  const badSignature = await request(app)
    .post('/api/billing/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('stripe-signature', stripeSignature(rawTwo, 'wrong_secret'))
    .send(rawTwo);
  assert.equal(badSignature.status, 400);
  assert.equal(badSignature.body.code, 'INVALID_WEBHOOK_SIGNATURE');

  const underpaid = {
    id: 'evt_stripe_underpaid',
    type: 'invoice.paid',
    data: {
      object: {
        ...invoiceTwo.data.object,
        id: 'in_test_3',
        payment_intent: 'pi_test_3',
        amount_paid: 1,
      },
    },
  };
  const rawUnderpaid = rawJson(underpaid);
  const rejected = await request(app)
    .post('/api/billing/webhooks/stripe')
    .set('Content-Type', 'application/json')
    .set('stripe-signature', stripeSignature(rawUnderpaid))
    .send(rawUnderpaid);
  assert.equal(rejected.status, 409);
  assert.equal(rejected.body.code, 'PAYMENT_AMOUNT_MISMATCH');
  assert.equal((await billingMe(token)).subscription.tokenBalance, 420);
});
