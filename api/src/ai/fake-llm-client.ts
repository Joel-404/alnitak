import { type LlmClient, LlmError, type LlmRequest } from './llm-client.ts';

export type FakeCall = { system: string; prompt: string; maxTokens: number };

type Responder = (request: LlmRequest<unknown>) => unknown;

// An LlmClient for tests and evals that never calls a provider. It answers with `respond`,
// validates the answer with the request's schema like the real client, and records every call.
export const createFakeLlmClient = ({
  model = 'fake-model',
  respond,
  usage = { inputTokens: 100, outputTokens: 50 },
}: {
  model?: string;
  respond: Responder;
  usage?: { inputTokens: number; outputTokens: number };
}) => {
  const calls: FakeCall[] = [];

  const client: LlmClient = {
    model,

    async generate(request) {
      calls.push({ system: request.system, prompt: request.prompt, maxTokens: request.maxTokens });

      const answer = respond(request as LlmRequest<unknown>);
      const result = request.schema.safeParse(answer);
      if (!result.success) {
        throw new LlmError('invalid_output', 'The fake answer does not match the schema', {
          cause: result.error,
        });
      }

      return { output: result.data, usage, model };
    },
  };

  return { client, calls };
};
