import crypto from 'node:crypto';
import { billingReturnBase, env, isPaymentGatewayConfigured } from '../config/env.js';
import { Plan } from '../models/Plan.js';
import { ApiError } from '../utils/ApiError.js';

const RAZORPAY_API = 'https://api.razorpay.com/v1';
const STRIPE_API = 'https://api.stripe.com/v1';
const REQUEST_TIMEOUT_MS = 20_000;

const safeEqual = (first, second) => {
  const left = Buffer.from(String(first));
  const right = Buffer.from(String(second));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
};

const hmacSha256 = (secret, payload) =>
  crypto.createHmac('sha256', secret).update(payload).digest('hex');

async function requestJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const text = await response.text();
    let data = null;

    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }

    if (!response.ok) {
      const providerMessage =
        data?.error?.description || data?.error?.message || data?.message || 'Payment provider error';
      throw new ApiError(
        502,
        'The payment provider could not complete this request. Please try again.',
        'PAYMENT_GATEWAY_ERROR',
        { providerMessage: String(providerMessage).slice(0, 300) }
      );
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error.name === 'AbortError') {
      throw new ApiError(
        504,
        'The payment provider timed out. Please try again.',
        'PAYMENT_GATEWAY_TIMEOUT'
      );
    }
    throw new ApiError(
      502,
      'Could not reach the payment provider. Check the server connection and try again.',
      'PAYMENT_GATEWAY_UNAVAILABLE'
    );
  } finally {
    clearTimeout(timer);
  }
}

function razorpayHeaders() {
  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64');
  return {
    Authorization: `Basic ${auth}`,
    'Content-Type': 'application/json',
  };
}

function stripeHeaders(extra = {}) {
  return {
    Authorization: `Bearer ${env.stripeSecretKey}`,
    'Stripe-Version': env.stripeApiVersion,
    ...extra,
  };
}

function stripeForm(params, prefix, value) {
  if (value === undefined || value === null || value === '') return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => stripeForm(params, `${prefix}[${index}]`, item));
    return;
  }
  if (typeof value === 'object') {
    Object.entries(value).forEach(([key, item]) => {
      stripeForm(params, prefix ? `${prefix}[${key}]` : key, item);
    });
    return;
  }
  params.append(prefix, String(value));
}

function stripeBody(payload) {
  const params = new URLSearchParams();
  Object.entries(payload).forEach(([key, value]) => stripeForm(params, key, value));
  return params.toString();
}

async function stripePost(path, payload, extraHeaders = {}) {
  return requestJson(`${STRIPE_API}${path}`, {
    method: 'POST',
    headers: stripeHeaders({
      'Content-Type': 'application/x-www-form-urlencoded',
      ...extraHeaders,
    }),
    body: stripeBody(payload),
  });
}

export function getGatewayStatus() {
  return {
    razorpay: isPaymentGatewayConfigured('razorpay'),
    stripe: isPaymentGatewayConfigured('stripe'),
  };
}

/* ------------------------------- Razorpay ------------------------------- */

export async function ensureRazorpayPlanId(plan) {
  if (plan.providerPlanIds?.razorpay) return plan.providerPlanIds.razorpay;

  const created = await requestJson(`${RAZORPAY_API}/plans`, {
    method: 'POST',
    headers: razorpayHeaders(),
    body: JSON.stringify({
      period: plan.interval === 'annual' ? 'yearly' : 'monthly',
      interval: 1,
      item: {
        name: plan.name,
        description: plan.description || plan.name,
        amount: plan.price,
        currency: plan.currency,
      },
      notes: { planId: plan._id.toString() },
    }),
  });

  if (!created?.id) {
    throw new ApiError(502, 'Razorpay did not return a plan id.', 'PAYMENT_GATEWAY_ERROR');
  }

  // Cache the provider id on the plan. Without this, every checkout would
  // create another provider-side plan for the same local plan.
  await Plan.updateOne(
    { _id: plan._id },
    { $set: { 'providerPlanIds.razorpay': created.id } }
  );
  if (plan.providerPlanIds) plan.providerPlanIds.razorpay = created.id;

  return created.id;
}

export async function createRazorpaySubscriptionCheckout({ plan, user, payment }) {
  const providerPlanId = await ensureRazorpayPlanId(plan);
  const subscription = await requestJson(`${RAZORPAY_API}/subscriptions`, {
    method: 'POST',
    headers: razorpayHeaders(),
    body: JSON.stringify({
      plan_id: providerPlanId,
      total_count: plan.interval === 'annual' ? 20 : 120,
      quantity: 1,
      customer_notify: 1,
      notes: {
        userId: user._id.toString(),
        planId: plan._id.toString(),
        paymentId: payment._id.toString(),
        kind: 'subscription',
      },
    }),
  });

  if (!subscription?.id) {
    throw new ApiError(502, 'Razorpay did not return a subscription id.', 'PAYMENT_GATEWAY_ERROR');
  }

  return {
    gateway: 'razorpay',
    keyId: env.razorpayKeyId,
    subscriptionId: subscription.id,
    orderId: '',
    amount: plan.price,
    currency: plan.currency,
    paymentId: payment._id.toString(),
    planName: plan.name,
  };
}

export async function createRazorpayOrderCheckout({ plan, user, payment }) {
  const order = await requestJson(`${RAZORPAY_API}/orders`, {
    method: 'POST',
    headers: razorpayHeaders(),
    body: JSON.stringify({
      amount: plan.price,
      currency: plan.currency,
      receipt: payment._id.toString(),
      notes: {
        userId: user._id.toString(),
        planId: plan._id.toString(),
        paymentId: payment._id.toString(),
        kind: 'token_pack',
      },
    }),
  });

  if (!order?.id) {
    throw new ApiError(502, 'Razorpay did not return an order id.', 'PAYMENT_GATEWAY_ERROR');
  }

  return {
    gateway: 'razorpay',
    keyId: env.razorpayKeyId,
    subscriptionId: '',
    orderId: order.id,
    amount: plan.price,
    currency: plan.currency,
    paymentId: payment._id.toString(),
    planName: plan.name,
  };
}

export async function fetchRazorpayPayment(paymentId) {
  return requestJson(`${RAZORPAY_API}/payments/${encodeURIComponent(paymentId)}`, {
    headers: razorpayHeaders(),
  });
}

export async function cancelRazorpaySubscription(
  subscriptionId,
  { atCycleEnd = true } = {}
) {
  return requestJson(`${RAZORPAY_API}/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
    method: 'POST',
    headers: razorpayHeaders(),
    body: JSON.stringify({ cancel_at_cycle_end: atCycleEnd ? 1 : 0 }),
  });
}

export function verifyRazorpayCheckoutSignature({ paymentId, orderId, subscriptionId, signature }) {
  if (!env.razorpayKeySecret) return false;
  const payload = subscriptionId
    ? `${paymentId}|${subscriptionId}`
    : `${orderId}|${paymentId}`;
  return safeEqual(hmacSha256(env.razorpayKeySecret, payload), signature);
}

export function verifyRazorpayWebhook(rawBody, signature) {
  if (!env.razorpayWebhookSecret) {
    throw new ApiError(
      503,
      'Razorpay webhooks are not configured on this server.',
      'WEBHOOK_NOT_CONFIGURED'
    );
  }
  const expected = hmacSha256(env.razorpayWebhookSecret, rawBody);
  if (!safeEqual(expected, signature || '')) {
    throw new ApiError(400, 'Invalid Razorpay webhook signature.', 'INVALID_WEBHOOK_SIGNATURE');
  }
}

/* -------------------------------- Stripe -------------------------------- */

export async function ensureStripePriceId(plan) {
  if (plan.providerPlanIds?.stripe) return plan.providerPlanIds.stripe;

  const price = await stripePost('/prices', {
    unit_amount: plan.price,
    currency: plan.currency.toLowerCase(),
    recurring: { interval: plan.interval === 'annual' ? 'year' : 'month' },
    product_data: {
      name: plan.name,
      ...(plan.description ? { description: plan.description } : {}),
    },
    metadata: { planId: plan._id.toString(), slug: plan.slug },
  });

  if (!price?.id) {
    throw new ApiError(502, 'Stripe did not return a price id.', 'PAYMENT_GATEWAY_ERROR');
  }

  await Plan.updateOne(
    { _id: plan._id },
    { $set: { 'providerPlanIds.stripe': price.id } }
  );
  if (plan.providerPlanIds) plan.providerPlanIds.stripe = price.id;

  return price.id;
}

export async function createStripeSubscriptionCheckout({ plan, user, payment }) {
  const priceId = await ensureStripePriceId(plan);
  const successUrl = `${billingReturnBase}/billing?payment=${payment._id}&gateway=stripe`;
  const cancelUrl = `${billingReturnBase}/billing?cancelled=1`;

  const session = await stripePost(
    '/checkout/sessions',
    {
      mode: 'subscription',
      success_url: successUrl,
      cancel_url: cancelUrl,
      client_reference_id: payment._id.toString(),
      line_items: [{ price: priceId, quantity: 1 }],
      metadata: {
        userId: user._id.toString(),
        planId: plan._id.toString(),
        paymentId: payment._id.toString(),
      },
      subscription_data: {
        metadata: {
          userId: user._id.toString(),
          planId: plan._id.toString(),
          paymentId: payment._id.toString(),
        },
      },
      allow_promotion_codes: false,
    },
    { 'Idempotency-Key': `checkout-${payment._id}` }
  );

  if (!session?.url || !session?.id) {
    throw new ApiError(502, 'Stripe did not return a checkout URL.', 'PAYMENT_GATEWAY_ERROR');
  }

  return {
    gateway: 'stripe',
    checkoutUrl: session.url,
    sessionId: session.id,
    paymentId: payment._id.toString(),
    planName: plan.name,
  };
}

export async function createStripeOrderCheckout({ plan, user, payment }) {
  const successUrl = `${billingReturnBase}/billing?payment=${payment._id}&gateway=stripe`;
  const cancelUrl = `${billingReturnBase}/billing?cancelled=1`;

  const session = await stripePost(
    '/checkout/sessions',
    {
      mode: 'payment',
      success_url: successUrl,
      cancel_url: cancelUrl,
      client_reference_id: payment._id.toString(),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: plan.currency.toLowerCase(),
            unit_amount: plan.price,
            product_data: {
              name: plan.name,
              ...(plan.description ? { description: plan.description } : {}),
            },
          },
        },
      ],
      metadata: {
        userId: user._id.toString(),
        planId: plan._id.toString(),
        paymentId: payment._id.toString(),
      },
      payment_intent_data: {
        metadata: {
          userId: user._id.toString(),
          planId: plan._id.toString(),
          paymentId: payment._id.toString(),
        },
      },
    },
    { 'Idempotency-Key': `checkout-${payment._id}` }
  );

  if (!session?.url || !session?.id) {
    throw new ApiError(502, 'Stripe did not return a checkout URL.', 'PAYMENT_GATEWAY_ERROR');
  }

  return {
    gateway: 'stripe',
    checkoutUrl: session.url,
    sessionId: session.id,
    paymentId: payment._id.toString(),
    planName: plan.name,
  };
}

export async function fetchStripeSession(sessionId, { expandInvoice = false } = {}) {
  const params = new URLSearchParams();
  if (expandInvoice) params.append('expand[]', 'invoice');
  const query = params.toString();
  return requestJson(`${STRIPE_API}/checkout/sessions/${encodeURIComponent(sessionId)}${query ? `?${query}` : ''}`, {
    headers: stripeHeaders(),
  });
}

export async function fetchStripeInvoice(invoiceId) {
  return requestJson(`${STRIPE_API}/invoices/${encodeURIComponent(invoiceId)}`, {
    headers: stripeHeaders(),
  });
}

export async function cancelStripeSubscription(subscriptionId) {
  return stripePost(`/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    cancel_at_period_end: true,
  });
}

export async function cancelStripeSubscriptionImmediately(subscriptionId) {
  return requestJson(`${STRIPE_API}/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: 'DELETE',
    headers: stripeHeaders(),
  });
}

export function verifyStripeWebhook(rawBody, signatureHeader) {
  if (!env.stripeWebhookSecret) {
    throw new ApiError(
      503,
      'Stripe webhooks are not configured on this server.',
      'WEBHOOK_NOT_CONFIGURED'
    );
  }

  const parts = String(signatureHeader || '')
    .split(',')
    .map((part) => part.trim());

  const timestamp = parts.find((part) => part.startsWith('t='))?.slice(2);
  const signatures = parts
    .filter((part) => part.startsWith('v1='))
    .map((part) => part.slice(3));

  if (!timestamp || !signatures.length) {
    throw new ApiError(400, 'Missing Stripe webhook signature.', 'INVALID_WEBHOOK_SIGNATURE');
  }

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) {
    throw new ApiError(400, 'Stripe webhook timestamp is outside the allowed window.', 'STALE_WEBHOOK');
  }

  const expected = hmacSha256(env.stripeWebhookSecret, `${timestamp}.${rawBody}`);
  if (!signatures.some((signature) => safeEqual(expected, signature))) {
    throw new ApiError(400, 'Invalid Stripe webhook signature.', 'INVALID_WEBHOOK_SIGNATURE');
  }
}
