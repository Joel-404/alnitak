import { type LlmClient, LlmError, type LlmErrorKind, llmErrorToHttp } from '../ai/llm-client.ts';
import {
  buildMatchPrompt,
  MATCH_MAX_TOKENS,
  MATCH_PROMPT_VERSION,
  MATCH_SYSTEM_PROMPT,
  matchAnalysisSchema,
  matchInputHash,
} from '../ai/prompts/match-analysis.ts';
import type { AiUsage, AiUsageRepository } from '../repositories/ai-usage.repository.ts';
import type { ApplicationsRepository } from '../repositories/applications.repository.ts';
import type {
  MatchAnalysesRepository,
  MatchAnalysis,
} from '../repositories/match-analyses.repository.ts';
import type { ResumesRepository } from '../repositories/resumes.repository.ts';
import { HttpError } from '../utils/http-error.ts';

export type MatchOutcome = {
  analysis: MatchAnalysis;
  // true when an identical earlier analysis was returned instead of calling the model.
  cached: boolean;
};

export type UsageReport = {
  today: { analyses: number; limit: number; resetsAt: Date };
  month: AiUsage & { since: Date };
};

export type MatchService = {
  analyze(userId: string, applicationId: string, resumeId: string): Promise<MatchOutcome>;
  // Like analyze, but only from what is already stored. Used by the demo account.
  findStored(userId: string, applicationId: string, resumeId: string): Promise<MatchOutcome>;
  list(userId: string, applicationId: string): Promise<MatchAnalysis[]>;
  usage(userId: string): Promise<UsageReport>;
};

type Dependencies = {
  applications: Pick<ApplicationsRepository, 'findById'>;
  resumes: Pick<ResumesRepository, 'findById'>;
  analyses: MatchAnalysesRepository;
  aiUsage: AiUsageRepository;
  llm: LlmClient | null;
  dailyLimit: number;
  now?: () => Date;
};

const startOfUtcDay = (date: Date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

const startOfUtcMonth = (date: Date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));

const toDay = (date: Date) => date.toISOString().slice(0, 10);

// The provider did not produce an answer, so there is nothing to pay. A timeout is not here:
// the model may have been working, and billing, when the wait ended.
const FREE_FAILURES = new Set<LlmErrorKind>(['not_configured', 'unavailable', 'rate_limited']);

const nextUtcDay = (date: Date) => new Date(startOfUtcDay(date).getTime() + 24 * 60 * 60 * 1000);

export const createMatchService = ({
  applications,
  resumes,
  analyses,
  aiUsage,
  llm,
  dailyLimit,
  now = () => new Date(),
}: Dependencies): MatchService => ({
  async analyze(userId, applicationId, resumeId) {
    // Ownership first: someone else's application or CV is a 404 whatever else is wrong.
    const application = await applications.findById(userId, applicationId);
    if (!application) {
      throw new HttpError(404, 'Application not found');
    }

    const resume = await resumes.findById(userId, resumeId);
    if (!resume) {
      throw new HttpError(404, 'Resume not found');
    }

    if (!application.jobDescription) {
      throw new HttpError(422, 'Add the job description to the application before analyzing it');
    }

    if (!llm) {
      throw new HttpError(503, 'AI features are not configured');
    }

    const input = {
      company: application.company,
      position: application.position,
      jobDescription: application.jobDescription,
      resume: resume.content,
    };

    const inputHash = matchInputHash(input, llm.model);

    // Same CV, offer, model and prompt as an earlier analysis of this application: reuse it.
    // Nothing is stored and the quota is not touched.
    const cached = await analyses.findCached(userId, applicationId, inputHash);
    if (cached) {
      return { analysis: cached, cached: true };
    }

    // Reserved before calling the model, so parallel requests, deleted applications and answers
    // that cannot be used all count. The day is fixed here: the call may end after midnight.
    const day = toDay(now());
    if (!(await aiUsage.reserve(userId, day, dailyLimit))) {
      throw new HttpError(429, 'Daily AI analysis limit reached, try again tomorrow', {
        limit: dailyLimit,
        resetsAt: nextUtcDay(now()).toISOString(),
      });
    }

    let answer;
    try {
      answer = await llm.generate({
        system: MATCH_SYSTEM_PROMPT,
        prompt: buildMatchPrompt(input),
        schema: matchAnalysisSchema,
        maxTokens: MATCH_MAX_TOKENS,
      });
    } catch (err) {
      if (err instanceof LlmError) {
        if (FREE_FAILURES.has(err.kind)) {
          await aiUsage.release(userId, day);
        }
        // Log the kind and the provider's reason, never the CV or the offer.
        console.error(`Match analysis failed (${err.kind}): ${err.message}`);
        throw llmErrorToHttp(err);
      }
      throw err;
    }

    await aiUsage.addTokens(userId, day, answer.usage);

    const analysis = await analyses.create({
      userId,
      applicationId,
      resumeId,
      result: answer.output,
      model: answer.model,
      promptVersion: MATCH_PROMPT_VERSION,
      inputHash,
      inputTokens: answer.usage.inputTokens,
      outputTokens: answer.usage.outputTokens,
    });

    if (!analysis) {
      throw new HttpError(409, 'The application or the CV was deleted during the analysis');
    }

    return { analysis, cached: false };
  },

  async findStored(userId, applicationId, resumeId) {
    if (!(await applications.findById(userId, applicationId))) {
      throw new HttpError(404, 'Application not found');
    }

    if (!(await resumes.findById(userId, resumeId))) {
      throw new HttpError(404, 'Resume not found');
    }

    const stored = await analyses.listForApplication(applicationId);
    const analysis = stored.find((item) => item.resumeId === resumeId);

    if (!analysis) {
      throw new HttpError(
        403,
        'The demo account only shows stored analyses. Create an account to run a new one',
      );
    }

    return { analysis, cached: true };
  },

  async list(userId, applicationId) {
    const application = await applications.findById(userId, applicationId);
    if (!application) {
      throw new HttpError(404, 'Application not found');
    }

    return analyses.listForApplication(applicationId);
  },

  async usage(userId) {
    const current = now();
    const [today, month] = await Promise.all([
      aiUsage.since(userId, toDay(current)),
      aiUsage.since(userId, toDay(startOfUtcMonth(current))),
    ]);

    return {
      today: { analyses: today.analyses, limit: dailyLimit, resetsAt: nextUtcDay(current) },
      month: { ...month, since: startOfUtcMonth(current) },
    };
  },
});
