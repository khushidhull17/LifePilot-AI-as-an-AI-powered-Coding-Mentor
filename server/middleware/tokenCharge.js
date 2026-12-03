import { ApiError } from '../utils/ApiError.js';
import { refundTokens, spendTokens } from '../services/billingService.js';

/**
 * Deducts a fixed token cost before an AI action runs. The charge is refunded
 * automatically if the handler responds with an error, so users are never
 * charged for failed provider calls.
 */
export const chargeTokens = (actionKey) => async (req, res, next) => {
  if (!req.user) {
    next(new ApiError(401, 'Please log in to continue.', 'AUTH_REQUIRED'));
    return;
  }

  try {
    const charge = await spendTokens(req.user, actionKey);
    req.tokenCharge = charge;

    if (charge && !charge.skipped) {
      res.set('X-Token-Balance', String(charge.balance));
      let refunded = false;

      res.on('finish', () => {
        if (res.statusCode < 400 || refunded) return;
        refunded = true;
        // Refunds are best effort here; the original failure response should
        // never be delayed or replaced by a ledger write.
        refundTokens(charge).catch(() => {});
      });
    }

    next();
  } catch (error) {
    next(error);
  }
};
