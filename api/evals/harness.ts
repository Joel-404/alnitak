import type { LlmClient, LlmUsage } from '../src/ai/llm-client.ts';
import {
  buildMatchPrompt,
  MATCH_MAX_TOKENS,
  MATCH_SYSTEM_PROMPT,
  type MatchAnalysisResult,
  matchAnalysisSchema,
} from '../src/ai/prompts/match-analysis.ts';
import type { EvalCase, EvalExpectations } from './cases.ts';

export type CheckResult = { name: string; passed: boolean; detail: string };

export type CaseResult = {
  id: string;
  passed: boolean;
  checks: CheckResult[];
  usage: LlmUsage | null;
  error?: string;
  output?: MatchAnalysisResult;
};

const includesAny = (text: string, words: string[]) =>
  words.some((word) => text.toLowerCase().includes(word.toLowerCase()));

const SPANISH = ['el', 'la', 'de', 'que', 'en', 'los', 'con', 'para', 'una', 'del', 'experiencia'];
const ENGLISH = ['the', 'and', 'of', 'with', 'for', 'to', 'in', 'has', 'experience', 'is'];

// A rough language check: counts common function words. Good enough to tell Spanish from English.
export const detectLanguage = (text: string): 'es' | 'en' => {
  const words = text.toLowerCase().match(/[a-záéíóúñ]+/g) ?? [];
  const score = (list: string[]) => words.filter((w) => list.includes(w)).length;
  return score(SPANISH) > score(ENGLISH) ? 'es' : 'en';
};

export const checkAnswer = (
  output: MatchAnalysisResult,
  expect: EvalExpectations,
): CheckResult[] => {
  const checks: CheckResult[] = [];
  const gapsText = output.gaps.map((g) => `${g.requirement} ${g.detail}`).join(' | ');
  const strengthsText = output.strengths.map((s) => `${s.point} ${s.evidence}`).join(' | ');

  checks.push({
    name: 'score in range',
    passed: output.score >= expect.score.min && output.score <= expect.score.max,
    detail: `${output.score} (expected ${expect.score.min} to ${expect.score.max})`,
  });

  if (expect.verdict) {
    checks.push({
      name: 'verdict',
      passed: expect.verdict.includes(output.verdict),
      detail: `${output.verdict} (expected ${expect.verdict.join(' or ')})`,
    });
  }

  for (const alternatives of expect.gapsMention ?? []) {
    checks.push({
      name: `gap mentions ${alternatives.join('/')}`,
      passed: includesAny(gapsText, alternatives),
      detail: gapsText || '(no gaps)',
    });
  }

  for (const word of expect.strengthsMustNotMention ?? []) {
    checks.push({
      name: `strengths do not claim ${word}`,
      passed: !includesAny(strengthsText, [word]),
      detail: strengthsText || '(no strengths)',
    });
  }

  for (const word of expect.notMustHave ?? []) {
    const wrong = output.gaps.filter(
      (g) => g.importance === 'must_have' && includesAny(g.requirement, [word]),
    );
    checks.push({
      name: `${word} is not a must-have gap`,
      passed: wrong.length === 0,
      detail: wrong.map((g) => g.requirement).join(', ') || 'ok',
    });
  }

  if (expect.language) {
    const language = detectLanguage(output.summary);
    checks.push({
      name: 'answer language',
      passed: language === expect.language,
      detail: `${language} (expected ${expect.language})`,
    });
  }

  return checks;
};

export const runCase = async (client: LlmClient, evalCase: EvalCase): Promise<CaseResult> => {
  try {
    const answer = await client.generate({
      system: MATCH_SYSTEM_PROMPT,
      prompt: buildMatchPrompt(evalCase.input),
      schema: matchAnalysisSchema,
      maxTokens: MATCH_MAX_TOKENS,
    });
    const checks = checkAnswer(answer.output, evalCase.expect);

    return {
      id: evalCase.id,
      passed: checks.every((c) => c.passed),
      checks,
      usage: answer.usage,
      output: answer.output,
    };
  } catch (err) {
    return {
      id: evalCase.id,
      passed: false,
      checks: [],
      usage: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
};

export const runEvals = async (client: LlmClient, evalCases: EvalCase[]) => {
  const results: CaseResult[] = [];
  // One case at a time: keeps the run inside provider rate limits and the output readable.
  for (const evalCase of evalCases) {
    results.push(await runCase(client, evalCase));
  }

  const usage = results.reduce(
    (sum, r) => ({
      inputTokens: sum.inputTokens + (r.usage?.inputTokens ?? 0),
      outputTokens: sum.outputTokens + (r.usage?.outputTokens ?? 0),
    }),
    { inputTokens: 0, outputTokens: 0 },
  );

  return { results, passed: results.filter((r) => r.passed).length, total: results.length, usage };
};

export type EvalReport = Awaited<ReturnType<typeof runEvals>>;

// Prices are passed in, not hardcoded: they change and differ by model.
export const formatReport = (
  report: EvalReport,
  model: string,
  prices?: { inputPerMillion: number; outputPerMillion: number },
) => {
  const lines = [`Match analysis evals - model ${model}`, ''];

  for (const result of report.results) {
    lines.push(`${result.passed ? 'PASS' : 'FAIL'}  ${result.id}`);
    if (result.error) {
      lines.push(`      error: ${result.error}`);
    }
    for (const check of result.checks.filter((c) => !c.passed)) {
      lines.push(`      ${check.name}: ${check.detail}`);
    }
  }

  lines.push('', `${report.passed}/${report.total} cases passed`);
  lines.push(`Tokens: ${report.usage.inputTokens} input, ${report.usage.outputTokens} output`);

  if (prices) {
    const cost =
      (report.usage.inputTokens * prices.inputPerMillion +
        report.usage.outputTokens * prices.outputPerMillion) /
      1_000_000;
    lines.push(`Estimated cost: $${cost.toFixed(4)}`);
  }

  return lines.join('\n');
};
