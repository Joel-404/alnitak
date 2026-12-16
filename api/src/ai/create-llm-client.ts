import { createAnthropicClient } from './anthropic-client.ts';
import type { LlmClient } from './llm-client.ts';

// null when no API key is set: the API still runs and only the AI endpoints answer 503.
export const createLlmClient = (config: {
  anthropicApiKey: string | undefined;
  anthropicModel: string;
}): LlmClient | null =>
  config.anthropicApiKey
    ? createAnthropicClient({ apiKey: config.anthropicApiKey, model: config.anthropicModel })
    : null;
