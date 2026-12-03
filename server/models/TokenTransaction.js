import mongoose from 'mongoose';

export const TOKEN_TRANSACTION_TYPES = [
  'grant',
  'usage',
  'refund',
  'purchase',
  'adjustment',
  'expiry',
];

/**
 * Append-only token ledger. Amounts are signed: grants and purchases are
 * positive, AI usage is negative. balanceAfter makes the history auditable
 * without replaying every row.
 */
const tokenTransactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    subscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subscription',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: TOKEN_TRANSACTION_TYPES,
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      validate: {
        validator: Number.isInteger,
        message: 'Token amount must be a whole number',
      },
    },
    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },
    actionKey: { type: String, default: '', maxlength: 40 },
    description: { type: String, default: '', maxlength: 240 },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

tokenTransactionSchema.index({ userId: 1, createdAt: -1 });

export const TokenTransaction = mongoose.model('TokenTransaction', tokenTransactionSchema);
