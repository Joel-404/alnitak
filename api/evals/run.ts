// Runs the evals against the real model: `npm run eval`. Costs money, so it is not part of CI.
// Optional: EVAL_INPUT_PRICE and EVAL_OUTPUT_PRICE (USD per million tokens) to print the cost.
import { createAnthropicClient } from '../src/ai/anthropic-client.ts';
import { cases } from './cases.ts';
import { formatReport, runEvals } from './harness.ts';

const apiKey = process.env.ANTHROPIC_API_KEY;
const model = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';

if (!apiKey) {
  console.error('ANTHROPIC_API_KEY is not set. Add it to api/.env to run the evals.');
  process.exit(1);
}

const only = process.argv[2];
const selected = only ? cases.filter((c) => c.id === only) : cases;

const inputPrice = Number(process.env.EVAL_INPUT_PRICE);
const outputPrice = Number(process.env.EVAL_OUTPUT_PRICE);
const prices =
  inputPrice > 0 && outputPrice > 0
    ? { inputPerMillion: inputPrice, outputPerMillion: outputPrice }
    : undefined;

const report = await runEvals(createAnthropicClient({ apiKey, model }), selected);
console.log(formatReport(report, model, prices));
process.exit(report.passed === report.total ? 0 : 1);
