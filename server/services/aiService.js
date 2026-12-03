import { ApiError } from '../utils/ApiError.js';
import { parseJsonFromText } from '../utils/parseJson.js';
import { generateText } from './aiGateway.js';

export {
  createToolChat,
  generateChat,
  generateText,
  getAiStatus,
  mapAiError,
} from './aiGateway.js';

/**
 * Ask the configured AI provider for JSON, parse it and validate it with a Zod
 * schema. One repair attempt is made if the model returns malformed output.
 */
export async function generateJson({
  systemInstruction,
  prompt,
  schema,
  temperature = 0.45,
  maxOutputTokens = 6000,
}) {
  let firstError = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const repairNote =
      attempt === 0
        ? ''
        : '\n\nYour previous answer could not be parsed as valid JSON for the required shape. Return corrected JSON only. No markdown. No explanation.';

    try {
      const text = await generateText({
        systemInstruction,
        messages: [{ role: 'user', content: `${prompt}${repairNote}` }],
        temperature: attempt === 0 ? temperature : 0.2,
        maxOutputTokens,
      });

      const parsed = parseJsonFromText(text);
      return schema.parse(parsed);
    } catch (error) {
      // Provider failures (missing key, auth, quota, timeout) should reach the
      // client as-is instead of being disguised as a malformed JSON response.
      if (error instanceof ApiError) throw error;

      firstError = error;
      console.warn(`AI JSON attempt ${attempt + 1} failed:`, error.message);
    }
  }

  throw new ApiError(
    502,
    'The AI returned data in an unexpected format. Please try again.',
    'AI_INVALID_RESPONSE',
    process.env.NODE_ENV !== 'production' ? { reason: firstError?.message } : undefined
  );
}

/**
 * Multi-turn mentor chat. History is replayed as user/assistant turns and the
 * latest learner message is appended.
 */
export async function generateChatReply({ systemInstruction, history = [], message }) {
  const messages = [
    ...history.map((item) => ({
      role: item.role === 'assistant' ? 'assistant' : 'user',
      content: item.content,
    })),
    { role: 'user', content: message },
  ];

  return generateText({
    systemInstruction,
    messages,
    temperature: 0.72,
    maxOutputTokens: 3072,
  });
}
