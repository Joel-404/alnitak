import type { z } from 'zod';
import { HttpError } from '../utils/http-error.ts';

export type LlmUsage = {
  inputTokens: number;
  outputTokens: number;
};

export type LlmRequest<T> = {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  maxTokens: number;
};

export type LlmResult<T> = {
  output: T;
  usage: LlmUsage;
  model: string;
};

// What the rest of the app knows about a model provider. Services depend on this interface,
// so they are tested with a fake and the provider can change without touching them.
export interface LlmClient {
  readonly model: string;
  generate<T>(request: LlmRequest<T>): Promise<LlmResult<T>>;
}

export type LlmErrorKind =
  'not_configured' | 'unavailable' | 'timeout' | 'rate_limited' | 'refused' | 'invalid_output';

export class LlmError extends Error {
  readonly kind: LlmErrorKind;

  constructor(kind: LlmErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'LlmError';
    this.kind = kind;
  }
}

// Provider details stay in the logs; the client only learns what it can act on.
export const llmErrorToHttp = (err: LlmError): HttpError => {
  switch (err.kind) {
    case 'not_configured':
      return new HttpError(503, 'AI features are not configured');
    case 'unavailable':
    case 'timeout':
    case 'rate_limited':
      return new HttpError(503, 'The AI service is not available right now, try again later');
    case 'refused':
    case 'invalid_output':
      return new HttpError(502, 'The AI service returned an answer that could not be used');
  }
};
