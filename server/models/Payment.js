import mongoose from 'mongoose';

export const PAYMENT_STATUSES = ['created', 'paid', 'failed', 'refunded'];
export const PAYMENT_PROVIDERS = ['razorpay', 'stripe'];

/**
 * A single checkout attempt, used both for reconciliation and for the
 * customer-visible billing history. Provider ids are stored only on the server.
 */
const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Plan',
      required: true,
      index: true,
    },
    planSnapshot: {
      name: { type: String, required: true, maxlength: 80 },
      slug: { type: String, required: true, maxlength: 80 },
      kind: { type: String, enum: ['subscription', 'token_pack'], required: true },
      interval: { type: String, enum: ['monthly', 'annual', 'one_time'], required: true },
    },
    provider: {
      type: String,
      enum: PAYMENT_PROVIDERS,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'created',
      index: true,
    },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ['INR', 'USD'], required: true },
    providerOrderId: { type: String, default: '', maxlength: 200, index: true },
    providerPaymentId: { type: String, maxlength: 200 },
    providerCustomerId: { type: String, default: '', maxlength: 200 },
    providerSubscriptionId: { type: String, default: '', maxlength: 200, index: true },
    providerSessionId: { type: String, default: '', maxlength: 200, index: true },
    providerInvoiceId: { type: String, default: '', maxlength: 200 },
    tokensGranted: { type: Number, default: 0, min: 0 },
    failureReason: { type: String, default: '', maxlength: 300 },
    paidAt: { type: Date, default: null },
    // Set atomically when tokens/entitlement have been applied. It makes
    // webhook replays and "confirm" calls harmless even if they race.
    grantedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

paymentSchema.index({ provider: 1, providerPaymentId: 1 }, { unique: true, sparse: true });
paymentSchema.index({ userId: 1, createdAt: -1 });

export const Payment = mongoose.model('Payment', paymentSchema);
