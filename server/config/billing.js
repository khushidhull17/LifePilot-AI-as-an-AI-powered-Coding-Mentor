/**
 * Billing defaults. Prices are in the smallest currency unit (paise for INR,
 * cents for USD). Superadmins can edit the plans in MongoDB; these values are
 * only used to seed a fresh database and to define the AI action costs.
 */
export const DEFAULT_TOKEN_COSTS = Object.freeze({
  roadmap: 5,
  mentor: 1,
  debugger: 2,
  projects: 2,
  agent: 3,
});

export const TOKEN_ACTION_LABELS = Object.freeze({
  roadmap: 'Full roadmap generation',
  mentor: 'AI mentor message',
  debugger: 'Code debugging analysis',
  projects: 'Project recommendations',
  agent: 'Study agent run',
});

export const DEFAULT_PLANS = [
  {
    name: 'Starter',
    slug: 'starter-free',
    description:
      'Everything you need to begin: a personal roadmap, mentor help and a monthly AI token allowance.',
    kind: 'subscription',
    interval: 'monthly',
    price: 0,
    currency: 'INR',
    tokens: 20,
    features: [
      '20 AI tokens every month',
      'Personalised AI roadmap',
      'AI mentor with beginner-friendly explanations',
      'Progress tracking and practice zone',
    ],
    isActive: true,
    isDefaultFree: true,
    highlight: false,
    sortOrder: 0,
  },
  {
    name: 'Pro Learner',
    slug: 'pro-monthly',
    description:
      'For learners who study every day and want plenty of room for roadmaps, debugging and project ideas.',
    kind: 'subscription',
    interval: 'monthly',
    price: 49900,
    currency: 'INR',
    tokens: 200,
    features: [
      '200 AI tokens every month',
      'Everything in Starter',
      'Priority AI usage allowance',
      'Full project recommendation history',
    ],
    isActive: true,
    isDefaultFree: false,
    highlight: true,
    sortOrder: 1,
  },
  {
    name: 'Pro Learner Annual',
    slug: 'pro-annual',
    description:
      'A full year of Pro at a lower effective monthly price. The yearly token allowance is granted at activation.',
    kind: 'subscription',
    interval: 'annual',
    price: 499900,
    currency: 'INR',
    tokens: 2400,
    features: [
      '2,400 AI tokens for the year',
      'Everything in Pro Learner',
      'Two months cheaper than paying monthly',
      'Priority AI usage allowance',
    ],
    isActive: true,
    isDefaultFree: false,
    highlight: false,
    sortOrder: 2,
  },
  {
    name: '100 Token Booster',
    slug: 'tokens-100',
    description:
      'A one-time top-up for busy weeks. Tokens never reduce your plan allowance and stay until used.',
    kind: 'token_pack',
    interval: 'one_time',
    price: 19900,
    currency: 'INR',
    tokens: 100,
    features: ['100 extra AI tokens', 'One-time purchase', 'No change to your current plan', 'Tokens never expire'],
    isActive: true,
    isDefaultFree: false,
    highlight: false,
    sortOrder: 3,
  },
];
