import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Type } from '@google/genai';
import './support.js';
import { env } from '../config/env.js';
import {
  __resetAiGatewayForTests,
  __setAiFetchForTests,
  __setGeminiClientFactoryForTests,
  createToolChat,
  generateText,
  getAiStatus,
} from '../services/aiGateway.js';

const original = {
  tokenRouterApiKey: env.tokenRouterApiKey,
  geminiApiKey: env.geminiApiKey,
  grokApiKey: env.grokApiKey,
  linkAiApiKey: env.linkAiApiKey,
  linkAiModel: env.linkAiModel,
  deepseekApiKey: env.deepseekApiKey,
  aiModel: env.aiModel,
  aiFallbacks: [...env.aiFallbacks],
};

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

beforeEach(() => {
  env.tokenRouterApiKey = original.tokenRouterApiKey;
  env.geminiApiKey = original.geminiApiKey;
  env.grokApiKey = original.grokApiKey;
  env.linkAiApiKey = original.linkAiApiKey;
  env.linkAiModel = original.linkAiModel;
  env.deepseekApiKey = original.deepseekApiKey;
  env.aiModel = original.aiModel;
  env.aiFallbacks = [...original.aiFallbacks];
  __resetAiGatewayForTests();
});

after(() => {
  env.tokenRouterApiKey = original.tokenRouterApiKey;
  env.geminiApiKey = original.geminiApiKey;
  env.grokApiKey = original.grokApiKey;
  env.linkAiApiKey = original.linkAiApiKey;
  env.linkAiModel = original.linkAiModel;
  env.deepseekApiKey = original.deepseekApiKey;
  env.aiModel = original.aiModel;
  env.aiFallbacks = [...original.aiFallbacks];
  __resetAiGatewayForTests();
});

test('TokenRouter is the default OpenAI-compatible provider', async () => {
  env.tokenRouterApiKey = 'tr_test_key';
  env.aiFallbacks = [];

  const requests = [];
  __setAiFetchForTests(async (url, options) => {
    requests.push({
      url,
      authorization: options.headers.Authorization,
      body: JSON.parse(options.body),
    });
    return jsonResponse({
      choices: [{ message: { content: 'Hello from TokenRouter' } }],
    });
  });

  const status = getAiStatus();
  assert.equal(status.configured, true);
  assert.equal(status.provider, 'tokenrouter');
  assert.equal(status.label, 'TokenRouter');
  assert.equal(status.model, env.tokenRouterModel);

  const text = await generateText({
    systemInstruction: 'Be brief.',
    messages: [{ role: 'user', content: 'Hi' }],
    temperature: 0.2,
    maxOutputTokens: 128,
  });

  assert.equal(text, 'Hello from TokenRouter');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://api.tokenrouter.com/v1/chat/completions');
  assert.equal(requests[0].authorization, 'Bearer tr_test_key');
  assert.equal(requests[0].body.model, env.tokenRouterModel);
  assert.equal(requests[0].body.messages[0].role, 'system');
  assert.equal(requests[0].body.messages[1].content, 'Hi');
});

test('a rate-limited default provider falls back to the next configured provider', async () => {
  env.tokenRouterApiKey = 'tr_test_key';
  env.deepseekApiKey = 'ds_test_key';
  env.aiFallbacks = ['deepseek'];

  const hosts = [];
  __setAiFetchForTests(async (url) => {
    hosts.push(new URL(url).host);

    if (hosts.length === 1) {
      return jsonResponse({ error: { message: 'quota exceeded' } }, 429);
    }

    return jsonResponse({
      choices: [{ message: { content: 'Fallback reply' } }],
    });
  });

  const text = await generateText({
    messages: [{ role: 'user', content: 'Hi' }],
  });

  assert.equal(text, 'Fallback reply');
  assert.deepEqual(hosts, ['api.tokenrouter.com', 'api.deepseek.com']);
});

test('an invalid key returns a clear provider-specific error', async () => {
  env.tokenRouterApiKey = 'bad_key';
  env.aiFallbacks = [];

  __setAiFetchForTests(async () =>
    jsonResponse({ error: { message: 'Invalid API key' } }, 401)
  );

  await assert.rejects(
    () => generateText({ messages: [{ role: 'user', content: 'Hi' }] }),
    (error) => {
      assert.equal(error.code, 'AI_AUTH_FAILED');
      assert.match(error.message, /TokenRouter/);
      assert.match(error.message, /TOKEN_ROUTER_API_KEY/);
      return true;
    }
  );
});

test('a provider timeout returns an actionable AI_TIMEOUT error', async () => {
  env.tokenRouterApiKey = 'tr_test_key';
  env.aiFallbacks = [];

  __setAiFetchForTests(async () => {
    const error = new Error('This operation was aborted');
    error.name = 'AbortError';
    throw error;
  });

  await assert.rejects(
    () => generateText({ messages: [{ role: 'user', content: 'Hi' }] }),
    (error) => {
      assert.equal(error.code, 'AI_TIMEOUT');
      assert.match(error.message, /TokenRouter/);
      assert.match(error.message, /AI_TIMEOUT_MS/);
      assert.match(error.message, new RegExp(`${Math.round(env.aiTimeoutMs / 1000)} seconds`));
      return true;
    }
  );
});

test('tool calls are normalized and tool results are replayed', async () => {
  env.tokenRouterApiKey = 'tr_test_key';
  env.aiFallbacks = [];

  const bodies = [];
  __setAiFetchForTests(async (url, options) => {
    bodies.push(JSON.parse(options.body));

    if (bodies.length === 1) {
      return jsonResponse({
        choices: [
          {
            message: {
              content: '',
              tool_calls: [
                {
                  id: 'call_1',
                  type: 'function',
                  function: { name: 'getUserProgress', arguments: '{}' },
                },
              ],
            },
          },
        ],
      });
    }

    return jsonResponse({
      choices: [{ message: { content: 'You have 2 topics done.' } }],
    });
  });

  const chat = createToolChat({
    systemInstruction: 'agent',
    tools: [
      {
        name: 'getUserProgress',
        description: 'Read progress.',
        parameters: { type: 'object', properties: {} },
      },
    ],
    temperature: 0.4,
    maxOutputTokens: 100,
  });

  const first = await chat.send('What should I study next?');
  assert.equal(first.text, '');
  assert.equal(first.toolCalls.length, 1);
  assert.equal(first.toolCalls[0].name, 'getUserProgress');

  const second = await chat.sendToolResults([
    {
      id: first.toolCalls[0].id,
      name: 'getUserProgress',
      response: { completed: 2 },
    },
  ]);

  assert.equal(second.text, 'You have 2 topics done.');
  assert.equal(bodies[0].tools[0].function.name, 'getUserProgress');
  assert.deepEqual(
    bodies[1].messages.map((message) => message.role),
    ['system', 'user', 'assistant', 'tool']
  );
  assert.equal(bodies[1].messages[3].tool_call_id, 'call_1');
  assert.equal(bodies[1].messages[3].content, '{"completed":2}');
});

test('Gemini direct provider uses native content and JSON-schema declarations', async () => {
  env.tokenRouterApiKey = '';
  env.geminiApiKey = 'gemini_test_key';
  env.aiFallbacks = ['gemini'];

  let captured;
  __setGeminiClientFactoryForTests(() => ({
    models: {
      generateContent: async (request) => {
        captured = request;
        return { text: 'Hello from Gemini', functionCalls: [] };
      },
    },
  }));

  const chat = createToolChat({
    systemInstruction: 'agent',
    tools: [
      {
        name: 'getUserProgress',
        description: 'Read progress.',
        parameters: { type: 'object', properties: {} },
      },
    ],
  });

  const result = await chat.send('Hi');

  assert.equal(result.text, 'Hello from Gemini');
  assert.equal(getAiStatus().provider, 'gemini');
  assert.equal(captured.model, env.geminiModel);
  assert.deepEqual(captured.contents, [{ role: 'user', parts: [{ text: 'Hi' }] }]);
  assert.equal(captured.config.systemInstruction, 'agent');

  const declaration = captured.config.tools[0].functionDeclarations[0];
  assert.equal(declaration.name, 'getUserProgress');
  assert.equal(declaration.parameters.type, Type.OBJECT);
});

test('Gemini tool calls and function responses use native parts', async () => {
  env.tokenRouterApiKey = '';
  env.geminiApiKey = 'gemini_test_key';
  env.aiFallbacks = ['gemini'];

  const requests = [];
  __setGeminiClientFactoryForTests(() => ({
    models: {
      generateContent: async (request) => {
        requests.push(request);

        if (requests.length === 1) {
          return {
            text: '',
            functionCalls: [{ name: 'getUserProgress', args: {} }],
          };
        }

        return { text: 'All done', functionCalls: [] };
      },
    },
  }));

  const chat = createToolChat({
    systemInstruction: 'agent',
    tools: [
      {
        name: 'getUserProgress',
        description: 'Read progress.',
        parameters: { type: 'object', properties: {} },
      },
    ],
  });

  const first = await chat.send('What should I study next?');
  assert.equal(first.toolCalls.length, 1);
  assert.equal(first.toolCalls[0].name, 'getUserProgress');

  const second = await chat.sendToolResults([
    {
      id: first.toolCalls[0].id,
      name: 'getUserProgress',
      response: { completed: 1 },
    },
  ]);

  assert.equal(second.text, 'All done');
  assert.deepEqual(
    requests[1].contents.map((content) => content.role),
    ['user', 'model', 'user']
  );
  assert.equal(requests[1].contents[1].parts[0].functionCall.name, 'getUserProgress');
  assert.deepEqual(requests[1].contents[2].parts[0].functionResponse.response, {
    completed: 1,
  });
});

test('LinkAI is only active once a model name is configured', () => {
  env.tokenRouterApiKey = '';
  env.linkAiApiKey = 'la_test_key';
  env.linkAiModel = '';
  env.aiFallbacks = ['linkai'];

  assert.equal(getAiStatus().configured, false);

  env.linkAiModel = 'gpt-4o-mini';
  const status = getAiStatus();

  assert.equal(status.configured, true);
  assert.equal(status.provider, 'linkai');
  assert.equal(status.model, 'gpt-4o-mini');
});
