import { Router } from 'express';
import {
  getAuditLogs,
  getOverview,
  getUsers,
  removeUser,
  updateRole,
  updateStatus,
} from '../controllers/adminController.js';
import {
  createRoadmap,
  generateRoadmap,
  getAgentRun,
  getAgentRuns,
  getChat,
  getChats,
  getProgress,
  getProgressRecords,
  getProject,
  getProjects,
  getRoadmap,
  getRoadmaps,
  removeAgentRun,
  removeChat,
  removeProject,
  removeRoadmap,
  resetProgress,
  updateRoadmap,
  updateRoadmapActive,
  updateRoadmapStatus,
} from '../controllers/adminDataController.js';
import {
  adjustSubscriptionTokens,
  archiveBillingPlan,
  assignSubscription,
  cancelSubscription,
  createBillingPlan,
  getPayments,
  getPlans,
  getStats,
  getSubscriptions,
  updateBillingPlan,
} from '../controllers/adminBillingController.js';
import { requirePermission, protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { PERMISSIONS } from '../config/permissions.js';
import {
  adminAdjustTokensSchema,
  adminAgentRunQuerySchema,
  adminAssignPlanSchema,
  adminAuditQuerySchema,
  adminBillingPlanParamsSchema,
  adminBillingPlanSchema,
  adminBillingPlanUpdateSchema,
  adminBillingUserParamsSchema,
  adminChangeRoleSchema,
  adminChangeStatusSchema,
  adminContentParamsSchema,
  adminDataQuerySchema,
  adminPaymentsQuerySchema,
  adminRoadmapActiveSchema,
  adminRoadmapContentSchema,
  adminRoadmapCreateSchema,
  adminRoadmapGenerateSchema,
  adminRoadmapQuerySchema,
  adminRoadmapStatusSchema,
  adminSubscriptionsQuerySchema,
  adminUsersQuerySchema,
  adminUserIdSchema,
} from '../utils/schemas.js';

const router = Router();

router.use(protect);

router.get('/overview', requirePermission(PERMISSIONS.ADMIN_ACCESS), getOverview);

/* ----------------------------- User management ---------------------------- */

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

/* ----------------------------- Data management --------------------------- */

router.get(
  '/data/roadmaps',
  requirePermission(PERMISSIONS.DATA_READ),
  validate({ query: adminRoadmapQuerySchema }),
  getRoadmaps
);
router.post(
  '/data/roadmaps/generate',
  requirePermission(PERMISSIONS.DATA_MANAGE),
  aiLimiter,
  validate({ body: adminRoadmapGenerateSchema }),
  generateRoadmap
);
router.post(
  '/data/roadmaps',
  requirePermission(PERMISSIONS.DATA_MANAGE),
  validate({ body: adminRoadmapCreateSchema }),
  createRoadmap
);
router.get(
  '/data/roadmaps/:id',
  requirePermission(PERMISSIONS.DATA_READ),
  validate({ params: adminContentParamsSchema }),
  getRoadmap
);
router.patch(
  '/data/roadmaps/:id/status',
  requirePermission(PERMISSIONS.DATA_MANAGE),
  validate({ params: adminContentParamsSchema, body: adminRoadmapStatusSchema }),
  updateRoadmapStatus
);
router.patch(
  '/data/roadmaps/:id/active',
  requirePermission(PERMISSIONS.DATA_MANAGE),
  validate({ params: adminContentParamsSchema, body: adminRoadmapActiveSchema }),
  updateRoadmapActive
);
router.patch(
  '/data/roadmaps/:id',
  requirePermission(PERMISSIONS.DATA_MANAGE),
  validate({ params: adminContentParamsSchema, body: adminRoadmapContentSchema }),
  updateRoadmap
);
router.delete(
  '/data/roadmaps/:id',
  requirePermission(PERMISSIONS.DATA_MANAGE),
  validate({ params: adminContentParamsSchema }),
  removeRoadmap
);

router.get(
  '/data/progress',
  requirePermission(PERMISSIONS.DATA_READ),
  validate({ query: adminDataQuerySchema }),
  getProgressRecords
);
router.get(
  '/data/progress/:id',
  requirePermission(PERMISSIONS.DATA_READ),
  validate({ params: adminContentParamsSchema }),
  getProgress
);
router.delete(
  '/data/progress/:id',
  requirePermission(PERMISSIONS.DATA_MANAGE),
  validate({ params: adminContentParamsSchema }),
  resetProgress
);

router.get(
  '/data/chats',
  requirePermission(PERMISSIONS.DATA_READ),
  validate({ query: adminDataQuerySchema }),
  getChats
);
router.get(
  '/data/chats/:id',
  requirePermission(PERMISSIONS.DATA_READ),
  validate({ params: adminContentParamsSchema }),
  getChat
);
router.delete(
  '/data/chats/:id',
  requirePermission(PERMISSIONS.DATA_MANAGE),
  validate({ params: adminContentParamsSchema }),
  removeChat
);

router.get(
  '/data/projects',
  requirePermission(PERMISSIONS.DATA_READ),
  validate({ query: adminDataQuerySchema }),
  getProjects
);
router.get(
  '/data/projects/:id',
  requirePermission(PERMISSIONS.DATA_READ),
  validate({ params: adminContentParamsSchema }),
  getProject
);
router.delete(
  '/data/projects/:id',
  requirePermission(PERMISSIONS.DATA_MANAGE),
  validate({ params: adminContentParamsSchema }),
  removeProject
);

router.get(
  '/data/agent-runs',
  requirePermission(PERMISSIONS.DATA_READ),
  validate({ query: adminAgentRunQuerySchema }),
  getAgentRuns
);
router.get(
  '/data/agent-runs/:id',
  requirePermission(PERMISSIONS.DATA_READ),
  validate({ params: adminContentParamsSchema }),
  getAgentRun
);
router.delete(
  '/data/agent-runs/:id',
  requirePermission(PERMISSIONS.DATA_MANAGE),
  validate({ params: adminContentParamsSchema }),
  removeAgentRun
);

/* ------------------------------- Billing -------------------------------- */

router.get(
  '/billing/stats',
  requirePermission(PERMISSIONS.BILLING_READ),
  getStats
);
router.get(
  '/billing/plans',
  requirePermission(PERMISSIONS.BILLING_READ),
  getPlans
);
router.post(
  '/billing/plans',
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  validate({ body: adminBillingPlanSchema }),
  createBillingPlan
);
router.patch(
  '/billing/plans/:planId',
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  validate({ params: adminBillingPlanParamsSchema, body: adminBillingPlanUpdateSchema }),
  updateBillingPlan
);
router.delete(
  '/billing/plans/:planId',
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  validate({ params: adminBillingPlanParamsSchema }),
  archiveBillingPlan
);

router.get(
  '/billing/subscriptions',
  requirePermission(PERMISSIONS.BILLING_READ),
  validate({ query: adminSubscriptionsQuerySchema }),
  getSubscriptions
);
router.post(
  '/billing/subscriptions/:userId/plan',
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  validate({ params: adminBillingUserParamsSchema, body: adminAssignPlanSchema }),
  assignSubscription
);
router.post(
  '/billing/subscriptions/:userId/tokens',
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  validate({ params: adminBillingUserParamsSchema, body: adminAdjustTokensSchema }),
  adjustSubscriptionTokens
);
router.post(
  '/billing/subscriptions/:userId/cancel',
  requirePermission(PERMISSIONS.BILLING_MANAGE),
  validate({ params: adminBillingUserParamsSchema }),
  cancelSubscription
);

router.get(
  '/billing/payments',
  requirePermission(PERMISSIONS.BILLING_READ),
  validate({ query: adminPaymentsQuerySchema }),
  getPayments
);

router.get(
  '/audit-logs',
  requirePermission(PERMISSIONS.AUDIT_READ),
  validate({ query: adminAuditQuerySchema }),
  getAuditLogs
);

export default router;
