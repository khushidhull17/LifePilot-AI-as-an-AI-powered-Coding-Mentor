import mongoose from 'mongoose';

export const SUBSCRIPTION_STATUSES = ['active', 'past_due', 'cancelled', 'expired'];
export const SUBSCRIPTION_PROVIDERS = ['none', 'razorpay', 'stripe'];

const planSnapshotSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 80 },
    slug: { type: String, required: true, maxlength: 80 },
    kind: { type: String, enum: ['subscription', 'token_pack'], required: true },
    interval: { type: String, enum: ['monthly', 'annual', 'one_time'], required: true },
    price: { type: Number, min: 0, required: true },
    currency: { type: String, enum: ['INR', 'USD'], required: true },
    tokens: { type: Number, min: 0, required: true },
    isFree: { type: Boolean, default: false },
  },
  { _id: false }
);

/**
 * One billing record per user. `tokenBalance` is the only spendable balance;
 * every change is also written to TokenTransaction as an append-only ledger.
 */
const subscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Plan',
      required: true,
      index: true,
    },
    planSnapshot: {
      type: planSnapshotSchema,
      required: true,
    },
    status: {
      type: String,
      enum: SUBSCRIPTION_STATUSES,
      default: 'active',
      index: true,
    },
    provider: {
      type: String,
      enum: SUBSCRIPTION_PROVIDERS,
      default: 'none',
    },
    providerCustomerId: { type: String, default: '', maxlength: 200 },
    providerSubscriptionId: { type: String, default: '', maxlength: 200, index: true },
    providerPlanId: { type: String, default: '', maxlength: 200 },
    currentPeriodStart: { type: Date, required: true, default: Date.now },
    currentPeriodEnd: { type: Date, required: true, default: Date.now, index: true },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    tokenBalance: {
      type: Number,
      min: [0, 'Token balance cannot be negative'],
      default: 0,
    },
    tokensUsedTotal: { type: Number, min: 0, default: 0 },
    tokensGrantedTotal: { type: Number, min: 0, default: 0 },
    lastPaymentAt: { type: Date, default: null },
  },
  { timestamps: true }
);

subscriptionSchema.index({ status: 1, currentPeriodEnd: 1 });

subscriptionSchema.methods.planSnapshotFrom = function planSnapshotFrom(plan) {
  return {
    name: plan.name,
    slug: plan.slug,
    kind: plan.kind,
    interval: plan.interval,
    price: plan.price,
    currency: plan.currency,
    tokens: plan.tokens,
    isFree: plan.kind === 'subscription' && plan.price === 0 && plan.isDefaultFree === true,
  };
};

export const Subscription = mongoose.model('Subscription', subscriptionSchema);
