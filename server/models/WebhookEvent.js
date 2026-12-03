import mongoose from 'mongoose';

/**
 * Idempotency guard for payment webhooks. The compound unique index means a
 * replayed provider event is stored once and never credits tokens twice.
 */
const webhookEventSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ['razorpay', 'stripe'],
      required: true,
    },
    eventId: {
      type: String,
      required: true,
      maxlength: 200,
    },
    type: { type: String, default: '', maxlength: 120 },
    status: {
      type: String,
      enum: ['processing', 'processed', 'ignored', 'failed'],
      default: 'processing',
    },
    payloadHash: { type: String, default: '', maxlength: 128 },
    error: { type: String, default: '', maxlength: 500 },
    processedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

webhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });
webhookEventSchema.index({ createdAt: -1 });

export const WebhookEvent = mongoose.model('WebhookEvent', webhookEventSchema);
