import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { hasPermission } from '../config/permissions.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const signToken = (userId) =>
  jwt.sign({ sub: userId.toString() }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

/**
 * Read the Bearer token, verify it and attach the matching user to req.user.
 */
export const protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;

  if (!token) {
    throw new ApiError(401, 'Please log in to continue.', 'AUTH_REQUIRED');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new ApiError(401, 'Your session has expired. Please log in again.', 'INVALID_TOKEN');
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new ApiError(401, 'This account no longer exists.', 'AUTH_REQUIRED');
  }

  // Suspending an account invalidates its existing JWTs immediately because
  // the user document is loaded fresh on every request.
  if (user.status === 'suspended') {
    throw new ApiError(
      403,
      'This account has been suspended. Please contact an administrator.',
      'ACCOUNT_SUSPENDED'
    );
  }

  req.user = user;
  next();
});

/**
 * Route guard for administration endpoints. Permissions are checked against
 * the freshly loaded user document, not values supplied by the browser.
 */
export const requirePermission = (permission) => (req, res, next) => {
  if (!hasPermission(req.user, permission)) {
    next(new ApiError(403, 'You do not have permission to perform this action.', 'PERMISSION_DENIED'));
    return;
  }

  next();
};
