import mongoose from 'mongoose';

export const PLAN_KINDS = ['subscription', 'token_pack'];
export const PLAN_INTERVALS = ['monthly', 'annual', 'one_time'];
export const PLAN_CURRENCIES = ['INR', 'USD'];

/**
 * A purchasable plan. Prices are stored in the smallest currency unit
 * (paise for INR, cents for USD) so no floating point maths is ever used for
 * money. The browser only ever sends a plan id; the amount comes from here.
 */
const planSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Plan name is required'],
      trim: true,
      minlength: [2, 'Plan name must be at least 2 characters'],
      maxlength: [80, 'Plan name cannot exceed 80 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9][a-z0-9-]{1,79}$/, 'Plan slug must use lowercase letters, numbers and dashes'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    kind: {
      type: String,
      enum: PLAN_KINDS,
      default: 'subscription',
      index: true,
    },
    interval: {
      type: String,
      enum: PLAN_INTERVALS,
      default: 'monthly',
    },
    price: {
      type: Number,
      min: [0, 'Price cannot be negative'],
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Price must be an integer in the smallest currency unit',
      },
    },
    currency: {
      type: String,
      enum: PLAN_CURRENCIES,
      default: 'INR',
    },
    tokens: {
      type: Number,
      min: [0, 'Token allowance cannot be negative'],
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Token allowance must be a whole number',
      },
    },
    features: {
      type: [{ type: String, trim: true, maxlength: 160 }],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isDefaultFree: {
      type: Boolean,
      default: false,
      index: true,
    },
    highlight: {
      type: Boolean,
      default: false,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    // Cached ids for gateway-side plan/price objects. These are never sent to
    // the browser and are cleared whenever amount, currency or interval change.
    providerPlanIds: {
      razorpay: { type: String, default: '' },
      stripe: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

planSchema.index({ isActive: 1, sortOrder: 1 });

planSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    _id: this._id,
    name: this.name,
    slug: this.slug,
    description: this.description,
    kind: this.kind,
    interval: this.interval,
    price: this.price,
    currency: this.currency,
    tokens: this.tokens,
    features: this.features,
    highlight: this.highlight,
    isDefaultFree: this.isDefaultFree,
    sortOrder: this.sortOrder,
  };
};

export const Plan = mongoose.model('Plan', planSchema);
