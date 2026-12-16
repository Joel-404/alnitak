import Anthropic, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  AuthenticationError,
  PermissionDeniedError,
  RateLimitError,
} from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { type LlmClient, LlmError } from './llm-client.ts';

type AnthropicClientOptions = {
  apiKey: string;
  model: string;
  timeoutMs?: number;
  maxRetries?: number;
  // Tests pass a fake fetch, so the real SDK runs end to end without network access.
  fetch?: typeof globalThis.fetch;
};

export const toLlmError = (err: unknown): LlmError => {
  if (err instanceof LlmError) {
    return err;
  }
  // Order matters: the timeout error is a connection error, which is an API error.
  if (err instanceof APIConnectionTimeoutError) {
    return new LlmError('timeout', 'The model provider did not answer in time', { cause: err });
  }
  if (err instanceof APIConnectionError) {
    return new LlmError('unavailable', 'Could not reach the model provider', { cause: err });
  }
  if (err instanceof RateLimitError) {
    return new LlmError('rate_limited', 'The model provider rate limited the request', {
      cause: err,
    });
  }
  if (err instanceof AuthenticationError || err instanceof PermissionDeniedError) {
    return new LlmError('not_configured', 'The model provider rejected the API key', {
      cause: err,
    });
  }
  if (err instanceof APIError) {
    return new LlmError('unavailable', `The model provider answered ${err.status}`, { cause: err });
  }
  return new LlmError('unavailable', 'Unexpected error calling the model provider', { cause: err });
};

export const createAnthropicClient = ({
  apiKey,
  model,
  timeoutMs = 30_000,
  maxRetries = 2,
  fetch,
}: AnthropicClientOptions): LlmClient => {
  const sdk = new Anthropic({ apiKey, timeout: timeoutMs, maxRetries, fetch });

  return {
    model,

    async generate({ system, prompt, schema, maxTokens }) {
      let message;

      try {
        // create() instead of parse(): the stop reason has to be checked before reading the
        // text, because a refusal or a cut-off answer is not valid JSON.
        message = await sdk.messages.create({
          model,
          max_tokens: maxTokens,
          system,
          messages: [{ role: 'user', content: prompt }],
          output_config: { format: zodOutputFormat(schema) },
        });
      } catch (err) {
        throw toLlmError(err);
      }

      if (message.stop_reason === 'refusal') {
        throw new LlmError('refused', 'The model declined to answer');
      }
      if (message.stop_reason === 'max_tokens') {
        throw new LlmError('invalid_output', 'The model answer was cut off by max_tokens');
      }

      const text = message.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('');

      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch (err) {
        throw new LlmError('invalid_output', 'The model answer is not valid JSON', { cause: err });
      }

      // Structured outputs drop some constraints (min, max, lengths) from the schema sent to the
      // model, so the answer is always validated here against the full schema.
      const result = schema.safeParse(json);
      if (!result.success) {
        throw new LlmError('invalid_output', 'The model answer does not match the schema', {
          cause: result.error,
        });
      }

      return {
        output: result.data,
        usage: {
          inputTokens: message.usage.input_tokens,
          outputTokens: message.usage.output_tokens,
        },
        model: message.model,
      };
    },
  };
};
