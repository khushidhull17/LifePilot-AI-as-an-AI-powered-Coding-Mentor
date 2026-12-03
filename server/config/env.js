import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';
const jwtSecret = process.env.JWT_SECRET?.trim() || 'lifepilot-local-development-secret-change-me';
const superadminDemoFlag = process.env.ENABLE_SUPERADMIN_DEMO?.trim().toLowerCase();

if (isProduction && !process.env.JWT_SECRET?.trim()) {
  throw new Error('JWT_SECRET must be set in production.');
}

const billingCurrency = (process.env.BILLING_CURRENCY || 'INR').trim().toUpperCase();
if (!['INR', 'USD'].includes(billingCurrency)) {
  throw new Error('BILLING_CURRENCY must be INR or USD.');
}

const parseTokenCost = (name, fallback) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${name} must be a whole number of zero or more.`);
  }
  return value;
};

export const AI_PROVIDERS = ['tokenrouter', 'gemini', 'grok', 'linkai', 'deepseek'];

const providerAliases = new Map([
  ['tokenrouter', 'tokenrouter'],
  ['token-router', 'tokenrouter'],
  ['token_router', 'tokenrouter'],
  ['gemini', 'gemini'],
  ['google', 'gemini'],
  ['google-gemini', 'gemini'],
  ['grok', 'grok'],
  ['xai', 'grok'],
  ['x-ai', 'grok'],
  ['linkai', 'linkai'],
  ['link-ai', 'linkai'],
  ['link_ai', 'linkai'],
  ['deepseek', 'deepseek'],
  ['deep-seek', 'deepseek'],
]);

function normalizeProviderName(value = '') {
  return providerAliases.get(String(value).trim().toLowerCase()) || '';
}

function parseProviderList(value) {
  return String(value || '')
    .split(',')
    .map((item) => normalizeProviderName(item))
    .filter(Boolean);
}

const rawAiProvider = (process.env.AI_PROVIDER || 'tokenrouter').trim();
const aiProvider = normalizeProviderName(rawAiProvider);

if (!aiProvider) {
  throw new Error(
    `AI_PROVIDER must be one of: ${AI_PROVIDERS.join(', ')}. Received "${rawAiProvider}".`
  );
}

const fallbackSetting = process.env.AI_FALLBACKS;
const configuredFallbacks =
  fallbackSetting === undefined
    ? ['gemini', 'grok', 'linkai', 'deepseek']
    : fallbackSetting.trim().toLowerCase() === 'none' || fallbackSetting.trim() === ''
      ? []
      : parseProviderList(fallbackSetting);
const aiFallbacks = [...new Set(configuredFallbacks)].filter(
  (provider) => provider !== aiProvider
);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGODB_URI?.trim() || 'mongodb://127.0.0.1:27017/lifepilot',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() || '7d',
  clientUrl: process.env.CLIENT_URL?.trim() || 'http://localhost:5173',
  aiRateLimit: Number(process.env.AI_RATE_LIMIT || 30),
  aiProvider,
  aiFallbacks,
  aiModel: process.env.AI_MODEL?.trim() || '',
  // Full roadmaps can take several minutes on slower free models. This is a
  // per-provider request timeout; the client uses a slightly longer deadline.
  aiTimeoutMs: Math.max(5_000, Number(process.env.AI_TIMEOUT_MS || 300_000) || 300_000),
  tokenRouterApiKey: (
    process.env.TOKEN_ROUTER_API_KEY ||
    process.env.TOKENROUTER_API_KEY ||
    ''
  ).trim(),
  tokenRouterBaseUrl: (
    process.env.TOKEN_ROUTER_BASE_URL ||
    process.env.TOKENROUTER_BASE_URL ||
    'https://api.tokenrouter.com/v1'
  ).trim(),
  tokenRouterModel: (
    process.env.TOKEN_ROUTER_MODEL ||
    process.env.TOKENROUTER_MODEL ||
    'deepseek/deepseek-v4.1-flash-1017-free'
  ).trim(),
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
  grokApiKey: (process.env.GROK_API_KEY || process.env.XAI_API_KEY || '').trim(),
  grokBaseUrl: (
    process.env.GROK_BASE_URL ||
    process.env.XAI_BASE_URL ||
    'https://api.x.ai/v1'
  ).trim(),
  grokModel: (process.env.GROK_MODEL || process.env.XAI_MODEL || 'grok-4.7').trim(),
  linkAiApiKey: (process.env.LINK_AI_API_KEY || process.env.LINKAI_API_KEY || '').trim(),
  linkAiBaseUrl: (
    process.env.LINK_AI_BASE_URL ||
    process.env.LINKAI_BASE_URL ||
    'https://api1.link-ai.cc/v1'
  ).trim(),
  // LinkAI exposes many model names, so the model must be chosen explicitly.
  linkAiModel: (process.env.LINK_AI_MODEL || process.env.LINKAI_MODEL || '').trim(),
  deepseekApiKey: process.env.DEEPSEEK_API_KEY?.trim() || '',
  deepseekBaseUrl: process.env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com',
  deepseekModel: process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat',
  // The superadmin demo exposes powerful actions, so it is off by default in
  // production and can be enabled explicitly when running a private demo.
  superadminDemoEnabled:
    superadminDemoFlag === undefined || superadminDemoFlag === ''
      ? !isProduction
      : ['1', 'true', 'yes', 'on'].includes(superadminDemoFlag),
  billingCurrency,
  // Fixed token costs per AI action. They are checked and deducted server-side
  // before the provider is called, then refunded automatically on failure.
  tokenCosts: {
    roadmap: parseTokenCost('TOKEN_COST_ROADMAP', 5),
    mentor: parseTokenCost('TOKEN_COST_MENTOR', 1),
    debugger: parseTokenCost('TOKEN_COST_DEBUGGER', 2),
    projects: parseTokenCost('TOKEN_COST_PROJECTS', 2),
    agent: parseTokenCost('TOKEN_COST_AGENT', 3),
  },
  // Razorpay: key id is safe to hand to the checkout widget; the secret and
  // webhook secret must never reach the browser.
  razorpayKeyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
  razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
  razorpayWebhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  // Stripe: secret key and webhook secret stay on the server only.
  stripeSecretKey: (process.env.STRIPE_SECRET_KEY || '').trim(),
  stripeWebhookSecret: (process.env.STRIPE_WEBHOOK_SECRET || '').trim(),
  stripeApiVersion: (process.env.STRIPE_API_VERSION || '2024-06-20').trim(),
};

const firstClientUrl = (env.clientUrl || 'http://localhost:5173')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean)[0];

export const billingReturnBase = firstClientUrl.replace(/\/$/, '');

export const isPaymentGatewayConfigured = (gateway) => {
  if (gateway === 'razorpay') {
    return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
  }
  if (gateway === 'stripe') {
    return Boolean(env.stripeSecretKey);
  }
  return false;
};

export const isWebhookConfigured = (gateway) => {
  if (gateway === 'razorpay') return Boolean(env.razorpayWebhookSecret);
  if (gateway === 'stripe') return Boolean(env.stripeWebhookSecret);
  return false;
};

/**
 * Providers are tried in this order. The first configured provider is the
 * default; the rest are fallbacks. Missing keys are skipped safely, so the app
 * can start with only one provider configured.
 */
export const getAiProviderOrder = () => [...new Set([env.aiProvider, ...env.aiFallbacks])];

export const isProviderConfigured = (name) => {
  const provider = normalizeProviderName(name);

  if (provider === 'tokenrouter') return Boolean(env.tokenRouterApiKey);
  if (provider === 'gemini') return Boolean(env.geminiApiKey);
  if (provider === 'grok') return Boolean(env.grokApiKey);
  if (provider === 'linkai') {
    return Boolean(
      env.linkAiApiKey && (env.linkAiModel || (provider === env.aiProvider && env.aiModel))
    );
  }
  if (provider === 'deepseek') return Boolean(env.deepseekApiKey);

  return false;
};

export const isAiConfigured = () => getAiProviderOrder().some(isProviderConfigured);
