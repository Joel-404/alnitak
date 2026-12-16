import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createAnthropicClient } from '../src/ai/anthropic-client.ts';
import { createFakeLlmClient } from '../src/ai/fake-llm-client.ts';
import { LlmError, type LlmErrorKind, llmErrorToHttp } from '../src/ai/llm-client.ts';

const schema = z.object({ score: z.number().int().min(0).max(100), summary: z.string() });
const request = { system: 'You compare CVs.', prompt: 'CV and offer here', schema, maxTokens: 500 };

type Captured = { url: string; body: Record<string, unknown> };

// A fetch that answers like the Messages API, so the real SDK runs without network access.
const fakeFetch = (status: number, payload: unknown, captured: Captured[] = []) =>
  (async (input: string | URL | Request, init?: RequestInit) => {
    captured.push({ url: String(input), body: JSON.parse(String(init?.body ?? '{}')) });
    return new Response(JSON.stringify(payload), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

const message = (text: string, stopReason = 'end_turn') => ({
  id: 'msg_test',
  type: 'message',
  role: 'assistant',
  model: 'claude-haiku-5-5',
  content: [{ type: 'text', text }],
  stop_reason: stopReason,
  stop_sequence: null,
  usage: { input_tokens: 120, output_tokens: 40 },
});

const apiError = (type: string) => ({ type: 'error', error: { type, message: 'provider detail' } });

const clientWith = (fetchImpl: typeof fetch, timeoutMs = 5_000) =>
  createAnthropicClient({
    apiKey: 'test-key',
    model: 'claude-haiku-5-5',
    maxRetries: 0,
    timeoutMs,
    fetch: fetchImpl,
  });

const rejectsWithKind = async (promise: Promise<unknown>, kind: LlmErrorKind) => {
  await assert.rejects(promise, (err: unknown) => {
    assert.ok(err instanceof LlmError, `expected LlmError, got ${String(err)}`);
    assert.equal(err.kind, kind);
    return true;
  });
};

describe('Anthropic LLM client', () => {
  it('sends the prompt with a JSON schema and returns the parsed output and token usage', async () => {
    const captured: Captured[] = [];
    const client = clientWith(
      fakeFetch(200, message(JSON.stringify({ score: 82, summary: 'Strong match' })), captured),
    );

    const result = await client.generate(request);

    assert.deepEqual(result.output, { score: 82, summary: 'Strong match' });
    assert.deepEqual(result.usage, { inputTokens: 120, outputTokens: 40 });
    assert.equal(result.model, 'claude-haiku-5-5');

    const body = captured[0].body;
    assert.match(captured[0].url, /\/v1\/messages/);
    assert.equal(body.model, 'claude-haiku-5-5');
    assert.equal(body.max_tokens, 500);
    assert.equal(body.system, 'You compare CVs.');
    assert.deepEqual(body.messages, [{ role: 'user', content: 'CV and offer here' }]);
    const format = (body.output_config as { format: { type: string; schema: unknown } }).format;
    assert.equal(format.type, 'json_schema');
    assert.ok(format.schema);
  });

  it('rejects an answer that does not match the schema', async () => {
    const client = clientWith(
      fakeFetch(200, message(JSON.stringify({ score: 150, summary: 'x' }))),
    );

    await rejectsWithKind(client.generate(request), 'invalid_output');
  });

  it('rejects an answer cut off by max_tokens', async () => {
    const client = clientWith(fakeFetch(200, message('{"score": 8', 'max_tokens')));

    await rejectsWithKind(client.generate(request), 'invalid_output');
  });

  it('reports a refusal as refused, not as broken output', async () => {
    const client = clientWith(fakeFetch(200, message("I can't help with that.", 'refusal')));

    await rejectsWithKind(client.generate(request), 'refused');
  });

  it('rejects an answer that is not JSON', async () => {
    const client = clientWith(fakeFetch(200, message('Score: 80')));

    await rejectsWithKind(client.generate(request), 'invalid_output');
  });

  it('maps provider errors to the kinds the app handles', async () => {
    const cases: Array<[number, string, LlmErrorKind]> = [
      [401, 'authentication_error', 'not_configured'],
      [429, 'rate_limit_error', 'rate_limited'],
      [500, 'api_error', 'unavailable'],
      [529, 'overloaded_error', 'unavailable'],
    ];

    for (const [status, type, kind] of cases) {
      await rejectsWithKind(clientWith(fakeFetch(status, apiError(type))).generate(request), kind);
    }
  });

  it('maps a network failure and a timeout', async () => {
    const down = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    const hangs = ((_input: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      })) as typeof fetch;

    await rejectsWithKind(clientWith(down).generate(request), 'unavailable');
    await rejectsWithKind(clientWith(hangs, 50).generate(request), 'timeout');
  });
});

describe('llmErrorToHttp', () => {
  it('turns each kind into a client-facing error without provider details', () => {
    const expected: Record<LlmErrorKind, number> = {
      not_configured: 503,
      unavailable: 503,
      timeout: 503,
      rate_limited: 503,
      refused: 502,
      invalid_output: 502,
    };

    for (const [kind, status] of Object.entries(expected)) {
      const http = llmErrorToHttp(new LlmError(kind as LlmErrorKind, 'provider detail'));
      assert.equal(http.status, status, kind);
      assert.doesNotMatch(http.message, /provider detail/);
    }
  });
});

describe('fake LLM client', () => {
  it('records calls and validates answers with the request schema', async () => {
    const { client, calls } = createFakeLlmClient({
      respond: () => ({ score: 70, summary: 'ok' }),
    });

    const result = await client.generate(request);

    assert.deepEqual(result.output, { score: 70, summary: 'ok' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].prompt, 'CV and offer here');

    const broken = createFakeLlmClient({ respond: () => ({ score: 'high' }) });
    await rejectsWithKind(broken.client.generate(request), 'invalid_output');
  });
});

describe('createLlmClient', () => {
  it('returns null without an API key and a client with one', async () => {
    const { createLlmClient } = await import('../src/ai/create-llm-client.ts');

    assert.equal(createLlmClient({ anthropicApiKey: undefined, anthropicModel: 'm' }), null);
    assert.equal(createLlmClient({ anthropicApiKey: 'k', anthropicModel: 'm' })?.model, 'm');
  });
});
