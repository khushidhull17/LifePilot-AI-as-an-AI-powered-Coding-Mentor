import { randomUUID } from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import {
  env,
  getAiProviderOrder,
  isProviderConfigured,
} from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * LifePilot's AI gateway.
 *
 * Every AI feature talks to this module instead of a single vendor SDK. Calls
 * go to the first configured provider, then fall back through the configured
 * provider list. TokenRouter is the default; Gemini, Grok, LinkAI and DeepSeek
 * can be used directly or as fallbacks.
 */

const providerDefinitions = {
  tokenrouter: {
    label: 'TokenRouter',
    style: 'openai',
    keyEnv: 'TOKEN_ROUTER_API_KEY',
    modelEnv: 'TOKEN_ROUTER_MODEL',
    apiKey: () => env.tokenRouterApiKey,
    baseUrl: () => env.tokenRouterBaseUrl,
    model: () => env.tokenRouterModel,
  },
  gemini: {
    label: 'Gemini',
    style: 'gemini',
    keyEnv: 'GEMINI_API_KEY',
    modelEnv: 'GEMINI_MODEL',
    apiKey: () => env.geminiApiKey,
    baseUrl: () => '',
    model: () => env.geminiModel,
  },
  grok: {
    label: 'Grok',
    style: 'openai',
    keyEnv: 'GROK_API_KEY',
    modelEnv: 'GROK_MODEL',
    apiKey: () => env.grokApiKey,
    baseUrl: () => env.grokBaseUrl,
    model: () => env.grokModel,
  },
  linkai: {
    label: 'LinkAI',
    style: 'openai',
    keyEnv: 'LINK_AI_API_KEY',
    modelEnv: 'LINK_AI_MODEL',
    apiKey: () => env.linkAiApiKey,
    baseUrl: () => env.linkAiBaseUrl,
    model: () => env.linkAiModel,
  },
  deepseek: {
    label: 'DeepSeek',
    style: 'openai',
    keyEnv: 'DEEPSEEK_API_KEY',
    modelEnv: 'DEEPSEEK_MODEL',
    apiKey: () => env.deepseekApiKey,
    baseUrl: () => env.deepseekBaseUrl,
    model: () => env.deepseekModel,
  },
};

const defaultGeminiClientFactory = (apiKey) =>
  new GoogleGenAI({ apiKey, httpOptions: { timeout: env.aiTimeoutMs } });
const geminiClients = new Map();
let geminiClientFactory = defaultGeminiClientFactory;
let fetchImpl = (...args) => globalThis.fetch(...args);

const MODEL_OVERRIDE = () => env.aiModel;

function getProviderRuntime(name) {
  const definition = providerDefinitions[name];
  if (!definition) return null;

  const apiKey = definition.apiKey();
  const model =
    name === env.aiProvider && MODEL_OVERRIDE()
      ? MODEL_OVERRIDE()
      : definition.model();

  if (!apiKey || !model) return null;

  return {
    name,
    label: definition.label,
    style: definition.style,
    keyEnv: definition.keyEnv,
    modelEnv: definition.modelEnv,
    apiKey,
    baseUrl: definition.baseUrl(),
    model,
  };
}

function getReadyProviders() {
  return getAiProviderOrder()
    .filter(isProviderConfigured)
    .map(getProviderRuntime)
    .filter(Boolean);
}

function getGeminiClient(apiKey) {
  if (!geminiClients.has(apiKey)) {
    geminiClients.set(apiKey, geminiClientFactory(apiKey));
  }
  return geminiClients.get(apiKey);
}

function providerLabel(provider) {
  return provider?.label || 'The AI provider';
}

function providerStatus(error) {
  const value = error?.status ?? error?.statusCode ?? error?.response?.status ?? error?.code;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function providerMessage(error) {
  const responseMessage =
    error?.response?.data?.error?.message ||
    error?.response?.data?.message ||
    error?.data?.error?.message ||
    error?.data?.message;

  return String(responseMessage || error?.message || error || 'Unknown AI error');
}

/**
 * Turn provider-specific failures into stable API errors. The message always
 * names the provider and the environment variable to check, but never leaks a
 * key.
 */
export function mapAiError(error, provider) {
  if (error instanceof ApiError) return error;

  const message = providerMessage(error);
  const status = providerStatus(error);
  const label = providerLabel(provider);
  const keyEnv = provider?.keyEnv || 'an AI provider API key';
  const modelEnv = provider?.modelEnv || 'the model setting';
  const lower = message.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    /api key|unauthenticated|unauthorized|authentication|permission denied|invalid token|incorrect api key/i.test(
      lower
    )
  ) {
    return new ApiError(
      503,
      `${label} rejected the API key. Check ${keyEnv} in server/.env and restart the server.`,
      'AI_AUTH_FAILED'
    );
  }

  if (status === 429 || /429|quota|rate limit|too many requests/i.test(lower)) {
    return new ApiError(
      429,
      'The AI service is busy or the API quota is used up. Please wait a moment and try again.',
      'AI_BUSY'
    );
  }

  if (
    status === 404 ||
    /model.*not.*found|not found.*model|unknown model|invalid model|does not exist/i.test(lower)
  ) {
    return new ApiError(
      502,
      `${label} could not use the configured model. Check ${modelEnv} in server/.env.`,
      'AI_MODEL_ERROR'
    );
  }

  if (/timeout|timed out|deadline|aborted|ETIMEDOUT|ECONNRESET|fetch failed/i.test(lower)) {
    const seconds = Math.round(env.aiTimeoutMs / 1000);
    return new ApiError(
      504,
      `${label} did not respond within ${seconds} seconds or the connection failed. Try again, raise AI_TIMEOUT_MS, or configure a faster model or fallback provider.`,
      'AI_TIMEOUT'
    );
  }

  return new ApiError(
    502,
    `${label} could not complete the request. Please try again in a moment.`,
    'AI_ERROR',
    env.isProduction ? undefined : { reason: message.slice(0, 500) }
  );
}

function notConfiguredError() {
  return new ApiError(
    503,
    'AI features are not configured yet. Add TOKEN_ROUTER_API_KEY (or another provider key) to server/.env and restart the server.',
    'AI_NOT_CONFIGURED'
  );
}

async function runWithFallback(operation) {
  const providers = getReadyProviders();

  if (!providers.length) {
    throw notConfiguredError();
  }

  const errors = [];

  for (const provider of providers) {
    try {
      return await operation(provider);
    } catch (error) {
      const mapped = mapAiError(error, provider);
      errors.push(mapped);

      if (providers.length > 1) {
        console.warn(
          `AI provider ${provider.label} failed (${mapped.code}); trying the next configured provider.`
        );
      }
    }
  }

  const primaryError = errors[0];
  if (errors.length > 1 && !env.isProduction) {
    primaryError.details = {
      attempts: errors.map((item) => ({ code: item.code, message: item.message })),
    };
  }

  throw primaryError;
}

function toOpenAiMessages(systemInstruction, messages) {
  const output = systemInstruction
    ? [{ role: 'system', content: systemInstruction }]
    : [];

  for (const message of messages) {
    if (message.role === 'tool') {
      output.push({
        role: 'tool',
        tool_call_id: message.toolCallId || message.name || 'tool_call',
        content:
          typeof message.content === 'string'
            ? message.content
            : JSON.stringify(message.content ?? {}),
      });
      continue;
    }

    if (message.role === 'assistant') {
      const assistant = {
        role: 'assistant',
        content: message.content || '',
      };

      if (message.toolCalls?.length) {
        assistant.tool_calls = message.toolCalls.map((call) => ({
          id: call.id,
          type: 'function',
          function: {
            name: call.name,
            arguments: JSON.stringify(call.args || {}),
          },
        }));
      }

      output.push(assistant);
      continue;
    }

    output.push({
      role: message.role === 'system' ? 'system' : 'user',
      content: String(message.content ?? ''),
    });
  }

  return output;
}

function toOpenAiTools(tools = []) {
  return tools.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters || { type: 'object', properties: {} },
    },
  }));
}

function parseToolArguments(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;

  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

function openAiEndpoint(baseUrl) {
  const base = String(baseUrl || '').replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(base)) return base;
  return `${base}/chat/completions`;
}

async function requestOpenAiCompatible(provider, options) {
  const {
    systemInstruction,
    messages,
    tools = [],
    temperature,
    maxOutputTokens,
  } = options;

  const body = {
    model: provider.model,
    messages: toOpenAiMessages(systemInstruction, messages),
    temperature,
    max_tokens: maxOutputTokens,
  };

  if (tools.length) {
    body.tools = toOpenAiTools(tools);
    body.tool_choice = 'auto';
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.aiTimeoutMs);

  let response;
  let raw = '';
  try {
    response = await fetchImpl(openAiEndpoint(provider.baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    raw = await response.text();
  } catch (error) {
    throw mapAiError(error, provider);
  } finally {
    clearTimeout(timeout);
  }

  let data = null;

  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      // Some gateways return HTML or plain text for upstream failures.
    }
  }

  if (!response.ok) {
    const message =
      data?.error?.message ||
      data?.message ||
      raw.slice(0, 500) ||
      `HTTP ${response.status}`;
    throw mapAiError(
      Object.assign(new Error(message), { status: response.status }),
      provider
    );
  }

  if (!data) {
    throw new ApiError(
      502,
      `${provider.label} returned an empty response. Please try again.`,
      'AI_EMPTY_RESPONSE'
    );
  }

  const message = data.choices?.[0]?.message || {};
  let content = message.content;

  if (Array.isArray(content)) {
    content = content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('');
  }

  content = String(content || '').trim();

  const toolCalls = (message.tool_calls || []).map((call) => ({
    id: call.id || randomUUID(),
    name: call.function?.name || call.name || 'unknown_tool',
    args: parseToolArguments(call.function?.arguments ?? call.arguments),
  }));

  if (!content && !toolCalls.length) {
    throw new ApiError(
      502,
      `${provider.label} returned an empty response. Please try again.`,
      'AI_EMPTY_RESPONSE'
    );
  }

  return { text: content, toolCalls, provider: provider.name };
}

const geminiTypes = {
  object: Type.OBJECT,
  array: Type.ARRAY,
  string: Type.STRING,
  number: Type.NUMBER,
  integer: Type.INTEGER,
  boolean: Type.BOOLEAN,
  null: Type.NULL,
};

function toGeminiSchema(schema) {
  if (!schema || typeof schema !== 'object') return schema;

  const converted = { ...schema };

  if (typeof converted.type === 'string') {
    converted.type =
      geminiTypes[converted.type.toLowerCase()] || converted.type.toUpperCase();
  }

  delete converted.additionalProperties;
  delete converted.$schema;
  delete converted.strict;

  if (converted.properties) {
    converted.properties = Object.fromEntries(
      Object.entries(converted.properties).map(([key, value]) => [
        key,
        toGeminiSchema(value),
      ])
    );
  }

  if (converted.items) {
    converted.items = toGeminiSchema(converted.items);
  }

  return converted;
}

function toGeminiTools(tools = []) {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: toGeminiSchema(tool.parameters || { type: 'object', properties: {} }),
  }));
}

function normalizeToolResponse(content) {
  if (content && typeof content === 'object') return content;
  if (typeof content !== 'string') return { result: content ?? null };

  try {
    return JSON.parse(content);
  } catch {
    return { result: content };
  }
}

function toGeminiContents(messages) {
  return messages
    .map((message) => {
      if (message.role === 'tool') {
        return {
          role: 'user',
          parts: [
            {
              functionResponse: {
                name: message.name || 'unknown_tool',
                response: normalizeToolResponse(message.content),
              },
            },
          ],
        };
      }

      if (message.role === 'assistant') {
        const parts = [];
        if (message.content) parts.push({ text: message.content });
        for (const call of message.toolCalls || []) {
          parts.push({
            functionCall: {
              name: call.name,
              args: call.args || {},
            },
          });
        }
        return { role: 'model', parts };
      }

      return {
        role: 'user',
        parts: [{ text: String(message.content ?? '') }],
      };
    })
    .filter((content) => content.parts.length);
}

async function requestGemini(provider, options) {
  const {
    systemInstruction,
    messages,
    tools = [],
    temperature,
    maxOutputTokens,
  } = options;

  const ai = getGeminiClient(provider.apiKey);
  const config = {
    systemInstruction,
    temperature,
    maxOutputTokens,
  };

  if (tools.length) {
    config.tools = [{ functionDeclarations: toGeminiTools(tools) }];
  }

  let response;
  try {
    response = await ai.models.generateContent({
      model: provider.model,
      contents: toGeminiContents(messages),
      config,
    });
  } catch (error) {
    throw mapAiError(error, provider);
  }

  const text = String(response.text || '').trim();
  const toolCalls = (response.functionCalls || []).map((call) => ({
    id: call.id || randomUUID(),
    name: call.name || 'unknown_tool',
    args: call.args || {},
  }));

  if (!text && !toolCalls.length) {
    throw new ApiError(
      502,
      `${provider.label} returned an empty response. Please try again.`,
      'AI_EMPTY_RESPONSE'
    );
  }

  return { text, toolCalls, provider: provider.name };
}

/**
 * Send a neutral chat request and return { text, toolCalls, provider }.
 * Providers are attempted in configured order until one succeeds.
 */
export async function generateChat({
  systemInstruction,
  messages = [],
  tools = [],
  temperature = 0.65,
  maxOutputTokens = 4096,
}) {
  return runWithFallback((provider) =>
    provider.style === 'gemini'
      ? requestGemini(provider, {
          systemInstruction,
          messages,
          tools,
          temperature,
          maxOutputTokens,
        })
      : requestOpenAiCompatible(provider, {
          systemInstruction,
          messages,
          tools,
          temperature,
          maxOutputTokens,
        })
  );
}

export async function generateText(options = {}) {
  const result = await generateChat(options);
  const text = String(result.text || '').trim();

  if (!text) {
    throw new ApiError(
      502,
      'The AI returned an empty response. Please try again.',
      'AI_EMPTY_RESPONSE'
    );
  }

  return text;
}

/**
 * A stateful, provider-agnostic tool-calling conversation.
 *
 * The neutral message history is replayed to whichever provider answers each
 * round, so a fallback can continue the same conversation if the primary
 * provider fails partway through.
 */
export function createToolChat({
  systemInstruction,
  tools = [],
  temperature = 0.4,
  maxOutputTokens = 3072,
}) {
  const messages = [];

  const request = async () => {
    const result = await generateChat({
      systemInstruction,
      messages,
      tools,
      temperature,
      maxOutputTokens,
    });

    messages.push({
      role: 'assistant',
      content: result.text,
      toolCalls: result.toolCalls,
    });

    return result;
  };

  return {
    async send(message) {
      messages.push({ role: 'user', content: message });
      return request();
    },

    async sendToolResults(results = []) {
      for (const result of results) {
        messages.push({
          role: 'tool',
          toolCallId: result.id,
          name: result.name,
          content: JSON.stringify(result.response ?? {}),
        });
      }

      return request();
    },

    get messages() {
      return messages;
    },
  };
}

/**
 * Safe, public status for /api/health and the admin overview. It never exposes
 * API keys.
 */
export function getAiStatus() {
  const ready = getReadyProviders();
  const primary = ready[0] || null;
  const fallbackProviders = ready.slice(1).map((provider) => ({
    name: provider.name,
    label: provider.label,
    model: provider.model,
  }));

  return {
    configured: ready.length > 0,
    provider: primary?.name || env.aiProvider,
    label:
      primary?.label ||
      providerDefinitions[env.aiProvider]?.label ||
      env.aiProvider,
    model: primary?.model || '',
    fallbacks: fallbackProviders,
  };
}

export function getProviderCatalog() {
  const readyNames = new Set(getReadyProviders().map((provider) => provider.name));

  return Object.entries(providerDefinitions).map(([name, definition]) => ({
    name,
    label: definition.label,
    style: definition.style,
    configured: readyNames.has(name),
    selected: name === env.aiProvider,
  }));
}

/**
 * Test-only hooks. Production code never calls these.
 */
export function __setAiFetchForTests(nextFetch) {
  fetchImpl = nextFetch ? (...args) => nextFetch(...args) : (...args) => globalThis.fetch(...args);
}

export function __setGeminiClientFactoryForTests(factory) {
  geminiClientFactory = factory || defaultGeminiClientFactory;
  geminiClients.clear();
}

export function __resetAiGatewayForTests() {
  geminiClients.clear();
  geminiClientFactory = defaultGeminiClientFactory;
  __setAiFetchForTests(null);
}
