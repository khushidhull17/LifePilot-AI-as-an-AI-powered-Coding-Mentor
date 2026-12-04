import { z } from 'zod';
import { ROLES } from '../config/permissions.js';

export const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'Invalid identifier');

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    email: z.string().trim().toLowerCase().email().max(160),
    password: z.string().min(8).max(72),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(1).max(72),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    skillLevel: z.enum(['absolute-beginner', 'beginner', 'intermediate']).optional(),
    preferredLanguage: z
      .enum([
        'HTML, CSS & JavaScript',
        'Python',
        'Java',
        'C',
        'C++',
        'React.js',
        'Full Stack Web Development',
      ])
      .optional(),
    dailyStudyTime: z.coerce.number().int().min(15).max(480).optional(),
    learningGoal: z.string().trim().max(300).optional(),
    onboardingCompleted: z.boolean().optional(),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(72),
    newPassword: z.string().min(8).max(72),
  })
  .strict();

export const adminUserIdSchema = z.object({ userId: objectIdSchema }).strict();

export const adminChangeRoleSchema = z.object({ role: z.enum(ROLES) }).strict();

export const adminChangeStatusSchema = z
  .object({ status: z.enum(['active', 'suspended']) })
  .strict();

export const adminUsersQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional().default(''),
    role: z.enum(['all', ...ROLES]).optional().default('all'),
    status: z.enum(['all', 'active', 'suspended']).optional().default('all'),
    isDemo: z.enum(['all', 'true', 'false']).optional().default('all'),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(12),
  })
  .strict();

export const adminAuditQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(15),
  })
  .strict();

const adminDataQueryShape = {
  search: z.string().trim().max(100).optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
};

export const adminDataQuerySchema = z.object(adminDataQueryShape).strict();

export const adminRoadmapQuerySchema = z
  .object({
    ...adminDataQueryShape,
    status: z.enum(['all', 'draft', 'published']).optional().default('all'),
    active: z.enum(['all', 'active', 'archived']).optional().default('all'),
  })
  .strict();

export const adminAgentRunQuerySchema = z
  .object({
    ...adminDataQueryShape,
    status: z
      .enum(['all', 'completed', 'awaiting_confirmation'])
      .optional()
      .default('all'),
  })
  .strict();

export const adminContentParamsSchema = z.object({ id: objectIdSchema }).strict();

export const adminRoadmapActiveSchema = z.object({ isActive: z.boolean() }).strict();

const adminRoadmapTopicSchema = z
  .object({
    _id: objectIdSchema.optional(),
    title: z.string().trim().min(3).max(160),
    explanation: z.string().trim().min(10).max(1500),
    estimatedMinutes: z.coerce.number().int().min(5).max(600).default(45),
    exercises: z.array(z.string().trim().min(1).max(400)).max(20).default([]),
    miniProject: z.string().trim().max(600).optional().default(''),
  })
  .strict();

const adminRoadmapPhaseSchema = z
  .object({
    _id: objectIdSchema.optional(),
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(5).max(800),
    estimatedHours: z.coerce.number().min(1).max(200).default(8),
    topics: z.array(adminRoadmapTopicSchema).min(1).max(12),
  })
  .strict();

export const adminRoadmapContentSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(20).max(1200),
    learningGoal: z.string().trim().max(300).optional().default(''),
    language: z.string().trim().max(80).optional().default(''),
    skillLevel: z.string().trim().max(40).optional().default(''),
    phases: z.array(adminRoadmapPhaseSchema).min(1).max(12),
  })
  .strict();

export const adminRoadmapCreateSchema = adminRoadmapContentSchema
  .extend({
    audience: z.enum(['single', 'selected', 'all']).optional().default('single'),
    ownerId: objectIdSchema.optional(),
    ownerIds: z.array(objectIdSchema).min(1).max(200).optional(),
    status: z.enum(['draft', 'published']).optional().default('draft'),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.audience === 'single' && !value.ownerId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ownerId'],
        message: 'Select the learner who should own this roadmap.',
      });
    }

    if (value.audience === 'selected' && !value.ownerIds?.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ownerIds'],
        message: 'Select at least one learner.',
      });
    }
  });

export const adminRoadmapStatusSchema = z
  .object({ status: z.enum(['draft', 'published']) })
  .strict();

export const adminRoadmapGenerateSchema = z
  .object({
    learningGoal: z.string().trim().min(5).max(300),
    language: z.string().trim().max(80).optional().default(''),
    skillLevel: z.enum(['absolute-beginner', 'beginner', 'intermediate']).optional().default('beginner'),
    dailyStudyTime: z.coerce.number().int().min(15).max(480).optional().default(60),
    focus: z.string().trim().max(300).optional().default(''),
  })
  .strict();

export const generateRoadmapSchema = z
  .object({
    goal: z.string().trim().max(300).optional(),
    language: z.string().trim().max(80).optional(),
    skillLevel: z.enum(['absolute-beginner', 'beginner', 'intermediate']).optional(),
    focus: z.string().trim().max(300).optional(),
  })
  .strict()
  .default({});

export const updateTopicSchema = z
  .object({
    completed: z.boolean(),
  })
  .strict();

export const mentorChatSchema = z
  .object({
    chatId: objectIdSchema.optional(),
    message: z.string().trim().min(1).max(4000),
  })
  .strict();

export const debuggerSchema = z
  .object({
    code: z.string().trim().min(1).max(12_000),
    language: z.string().trim().min(1).max(60),
    errorMessage: z.string().trim().max(4000).optional().default(''),
    question: z.string().trim().max(500).optional().default(''),
  })
  .strict();

export const recommendProjectsSchema = z
  .object({
    count: z.coerce.number().int().min(1).max(3).optional().default(3),
  })
  .strict()
  .default({});

export const agentRunSchema = z
  .object({
    message: z.string().trim().min(1).max(1000),
  })
  .strict();

export const agentConfirmSchema = z
  .object({
    actionId: objectIdSchema,
  })
  .strict();

/* -------------------------------- Billing -------------------------------- */

export const billingCheckoutSchema = z
  .object({
    planId: objectIdSchema,
    gateway: z.enum(['razorpay', 'stripe']),
  })
  .strict();

export const billingConfirmSchema = z
  .object({
    paymentId: objectIdSchema,
    razorpayPaymentId: z.string().trim().max(200).optional(),
    razorpayOrderId: z.string().trim().max(200).optional(),
    razorpaySubscriptionId: z.string().trim().max(200).optional(),
    razorpaySignature: z.string().trim().max(300).optional(),
  })
  .strict();

export const adminBillingPlanSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500).optional().default(''),
    kind: z.enum(['subscription', 'token_pack']).optional().default('subscription'),
    interval: z.enum(['monthly', 'annual', 'one_time']).optional().default('monthly'),
    price: z.coerce.number().int().min(0).max(100_000_000).optional().default(0),
    currency: z.enum(['INR', 'USD']).optional().default('INR'),
    tokens: z.coerce.number().int().min(0).max(1_000_000).optional().default(0),
    features: z.array(z.string().trim().min(1).max(160)).max(12).optional().default([]),
    isActive: z.boolean().optional().default(true),
    isDefaultFree: z.boolean().optional().default(false),
    highlight: z.boolean().optional().default(false),
    sortOrder: z.coerce.number().int().min(-100).max(100).optional().default(0),
  })
  .strict();

export const adminBillingPlanUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(500).optional(),
    kind: z.enum(['subscription', 'token_pack']).optional(),
    interval: z.enum(['monthly', 'annual', 'one_time']).optional(),
    price: z.coerce.number().int().min(0).max(100_000_000).optional(),
    currency: z.enum(['INR', 'USD']).optional(),
    tokens: z.coerce.number().int().min(0).max(1_000_000).optional(),
    features: z.array(z.string().trim().min(1).max(160)).max(12).optional(),
    isActive: z.boolean().optional(),
    isDefaultFree: z.boolean().optional(),
    highlight: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(-100).max(100).optional(),
  })
  .strict();

export const adminBillingPlanParamsSchema = z.object({ planId: objectIdSchema }).strict();
export const adminBillingUserParamsSchema = z.object({ userId: objectIdSchema }).strict();

export const adminSubscriptionsQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional().default(''),
    status: z
      .enum(['all', 'active', 'past_due', 'cancelled', 'expired'])
      .optional()
      .default('all'),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(12),
  })
  .strict();

export const adminAssignPlanSchema = z.object({ planId: objectIdSchema }).strict();

export const adminAdjustTokensSchema = z
  .object({
    amount: z.coerce
      .number()
      .int()
      .min(-100_000)
      .max(100_000)
      .refine((value) => value !== 0, 'Enter a non-zero token amount'),
    reason: z.string().trim().min(3).max(200),
  })
  .strict();

export const adminPaymentsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(15),
  })
  .strict();

export const idParamSchema = z.object({ id: objectIdSchema }).strict();

export const roadmapTopicParamsSchema = z.object({ topicId: objectIdSchema });
export const chatParamsSchema = z.object({ chatId: objectIdSchema });
export const agentRunParamsSchema = z.object({ runId: objectIdSchema });
export const challengeParamsSchema = z.object({
  challengeId: z.string().trim().min(2).max(100),
});

export const practiceQuerySchema = z
  .object({
    difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
    topic: z.string().trim().max(80).optional(),
    language: z.string().trim().max(80).optional(),
  })
  .strict();

/* ---------- Shapes expected from AI providers ---------- */

const aiTopicSchema = z.object({
  title: z.string().trim().min(3).max(160),
  explanation: z.string().trim().min(20).max(1500),
  estimatedMinutes: z.coerce.number().min(5).max(600).transform((value) => Math.round(value)).default(45),
  exercises: z.array(z.string().trim().min(3).max(400)).max(8).default([]),
  miniProject: z.string().trim().max(600).optional().default(''),
});

const aiPhaseSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(800),
  estimatedHours: z.coerce.number().min(1).max(200).transform((value) => Math.round(value)).default(8),
  topics: z.array(aiTopicSchema).min(1).max(12),
});

export const roadmapPlanSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(20).max(1200),
  phases: z.array(aiPhaseSchema).min(1).max(12),
});

export const debuggerAnalysisSchema = z.object({
  whatIsWrong: z.string().trim().min(5).max(2000),
  whyItHappened: z.string().trim().min(5).max(2000),
  howToFix: z.string().trim().min(5).max(2500),
  correctedCode: z.string().trim().min(1).max(12_000),
  prevention: z.string().trim().min(5).max(2000),
});

export const projectListSchema = z.object({
  projects: z
    .array(
      z.object({
        title: z.string().trim().min(3).max(160),
        description: z.string().trim().min(20).max(1200),
        difficulty: z.string().trim().max(40).default('beginner'),
        estimatedTime: z.string().trim().max(80).default(''),
        skills: z.array(z.string().trim().min(1).max(80)).min(1).max(10),
        features: z.array(z.string().trim().min(3).max(300)).min(2).max(12),
        steps: z.array(z.string().trim().min(3).max(500)).min(3).max(15),
      })
    )
    .min(1)
    .max(3),
});

export const saveRoadmapArgsSchema = roadmapPlanSchema;
export const updateTopicArgsSchema = z.object({
  topicId: objectIdSchema,
  completed: z.boolean(),
});
