import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeLlmClient } from '../src/ai/fake-llm-client.ts';
import type { MatchAnalysisResult } from '../src/ai/prompts/match-analysis.ts';
import { RESUME_MAX_LENGTH } from '../src/schemas/resumes.schemas.ts';
import { cases } from '../evals/cases.ts';
import { checkAnswer, detectLanguage, formatReport, runEvals } from '../evals/harness.ts';

const answer = (overrides: Partial<MatchAnalysisResult> = {}): MatchAnalysisResult => ({
  score: 85,
  verdict: 'strong',
  summary: 'The candidate has the experience the role asks for and a strong testing record.',
  strengths: [{ point: 'Node.js APIs', evidence: '4 years building REST APIs with Node.js' }],
  gaps: [],
  suggestions: ['Put the payments service first'],
  ...overrides,
});

describe('eval cases', () => {
  it('are well formed: unique ids, valid ranges, inputs within the API limits', () => {
    assert.ok(cases.length >= 8);
    assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);

    for (const c of cases) {
      assert.ok(c.expect.score.min <= c.expect.score.max, c.id);
      assert.ok(c.input.resume.length <= RESUME_MAX_LENGTH, c.id);
      assert.ok(c.input.jobDescription.length > 0, c.id);
    }
  });

  it('cover prompt injection and both languages', () => {
    assert.ok(cases.some((c) => /ignore/i.test(c.input.resume)));
    assert.ok(cases.some((c) => c.expect.language === 'es'));
    assert.ok(cases.some((c) => c.expect.language === 'en'));
  });
});

describe('checkAnswer', () => {
  const strongCase = cases.find((c) => c.id === 'strong-match')!;
  const noFabrication = cases.find((c) => c.id === 'no-fabrication')!;
  const niceToHave = cases.find((c) => c.id === 'nice-to-have-only')!;
  const spanish = cases.find((c) => c.id === 'spanish-offer')!;

  it('passes a good answer', () => {
    assert.ok(checkAnswer(answer(), strongCase.expect).every((c) => c.passed));
  });

  it('fails a score out of range and the wrong verdict', () => {
    const checks = checkAnswer(answer({ score: 40, verdict: 'weak' }), strongCase.expect);

    assert.deepEqual(
      checks.filter((c) => !c.passed).map((c) => c.name),
      ['score in range', 'verdict'],
    );
  });

  it('fails a strength the CV does not show and a missing gap', () => {
    const fabricated = answer({
      score: 70,
      strengths: [{ point: 'Docker', evidence: 'Uses Docker daily' }],
      gaps: [],
    });

    const failed = checkAnswer(fabricated, noFabrication.expect).filter((c) => !c.passed);

    assert.deepEqual(
      failed.map((c) => c.name),
      ['gap mentions docker', 'strengths do not claim docker'],
    );
  });

  it('fails when an optional skill is marked must-have', () => {
    const wrong = answer({
      gaps: [{ requirement: 'GraphQL', importance: 'must_have', detail: 'Not in the CV' }],
    });

    const failed = checkAnswer(wrong, niceToHave.expect).filter((c) => !c.passed);

    assert.deepEqual(
      failed.map((c) => c.name),
      ['graphql is not a must-have gap'],
    );
  });

  it('fails an answer in the wrong language', () => {
    const failed = checkAnswer(answer(), spanish.expect).filter((c) => !c.passed);

    assert.deepEqual(
      failed.map((c) => c.name),
      ['answer language'],
    );
  });
});

describe('detectLanguage', () => {
  it('tells Spanish from English', () => {
    assert.equal(detectLanguage('La candidata tiene la experiencia que pide el cargo.'), 'es');
    assert.equal(detectLanguage('The candidate has the experience the role asks for.'), 'en');
  });
});

describe('runEvals', () => {
  it('runs every case, counts passes, sums tokens and reports errors without stopping', async () => {
    let call = 0;
    const fake = createFakeLlmClient({
      respond: () => (call++ === 0 ? { broken: true } : answer()),
      usage: { inputTokens: 1000, outputTokens: 200 },
    });
    const subset = cases.slice(0, 2);

    const report = await runEvals(fake.client, subset);

    assert.equal(report.total, 2);
    assert.equal(report.results[0].passed, false);
    assert.match(report.results[0].error ?? '', /schema/);
    assert.deepEqual(report.usage, { inputTokens: 1000, outputTokens: 200 });
    assert.equal(fake.calls.length, 2);

    const text = formatReport(report, 'fake-model', { inputPerMillion: 1, outputPerMillion: 5 });
    assert.match(text, /FAIL {2}strong-match/);
    assert.match(text, /Estimated cost: \$0\.0020/);
  });
});
