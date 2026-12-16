import { type LlmClient, LlmError, llmErrorToHttp } from '../ai/llm-client.ts';
import {
  buildMatchPrompt,
  MATCH_MAX_TOKENS,
  MATCH_PROMPT_VERSION,
  MATCH_SYSTEM_PROMPT,
  matchAnalysisSchema,
  matchInputHash,
} from '../ai/prompts/match-analysis.ts';
import type { ApplicationsRepository } from '../repositories/applications.repository.ts';
import type {
  MatchAnalysesRepository,
  MatchAnalysis,
} from '../repositories/match-analyses.repository.ts';
import type { ResumesRepository } from '../repositories/resumes.repository.ts';
import { HttpError } from '../utils/http-error.ts';

export type MatchService = {
  analyze(userId: string, applicationId: string, resumeId: string): Promise<MatchAnalysis>;
  list(userId: string, applicationId: string): Promise<MatchAnalysis[]>;
};

type Dependencies = {
  applications: Pick<ApplicationsRepository, 'findById'>;
  resumes: Pick<ResumesRepository, 'findById'>;
  analyses: MatchAnalysesRepository;
  llm: LlmClient | null;
};

export const createMatchService = ({
  applications,
  resumes,
  analyses,
  llm,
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
        // Log the kind and the provider's reason, never the CV or the offer.
        console.error(`Match analysis failed (${err.kind}): ${err.message}`);
        throw llmErrorToHttp(err);
      }
      throw err;
    }

    return analyses.create({
      userId,
      applicationId,
      resumeId,
      result: answer.output,
      model: answer.model,
      promptVersion: MATCH_PROMPT_VERSION,
      inputHash: matchInputHash(input, llm.model),
      inputTokens: answer.usage.inputTokens,
      outputTokens: answer.usage.outputTokens,
    });
  },

  async list(userId, applicationId) {
    const application = await applications.findById(userId, applicationId);
    if (!application) {
      throw new HttpError(404, 'Application not found');
    }

    return analyses.listForApplication(applicationId);
  },
});
