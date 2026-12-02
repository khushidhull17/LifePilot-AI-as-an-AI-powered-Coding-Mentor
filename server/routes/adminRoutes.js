import { Router } from 'express';
import {
  getAuditLogs,
  getOverview,
  getUsers,
  removeUser,
  updateRole,
  updateStatus,
} from '../controllers/adminController.js';
import { requirePermission, protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../config/permissions.js';
import {
  adminAuditQuerySchema,
  adminChangeRoleSchema,
  adminChangeStatusSchema,
  adminUsersQuerySchema,
  adminUserIdSchema,
} from '../utils/schemas.js';

const router = Router();

router.use(protect);

router.get(
  '/overview',
  requirePermission(PERMISSIONS.ADMIN_ACCESS),
  getOverview
);
router.get(
  '/users',
  requirePermission(PERMISSIONS.USERS_READ),
  validate({ query: adminUsersQuerySchema }),
  getUsers
);
router.patch(
  '/users/:userId/role',
  requirePermission(PERMISSIONS.USERS_ROLE),
  validate({ params: adminUserIdSchema, body: adminChangeRoleSchema }),
  updateRole
);
router.patch(
  '/users/:userId/status',
  requirePermission(PERMISSIONS.USERS_STATUS),
  validate({ params: adminUserIdSchema, body: adminChangeStatusSchema }),
  updateStatus
);
router.delete(
  '/users/:userId',
  requirePermission(PERMISSIONS.USERS_DELETE),
  validate({ params: adminUserIdSchema }),
  removeUser
);
router.get(
  '/audit-logs',
  requirePermission(PERMISSIONS.AUDIT_READ),
  validate({ query: adminAuditQuerySchema }),
  getAuditLogs
);

export default router;
