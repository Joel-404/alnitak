import type { Pool } from 'pg';
import type { MatchAnalysisResult } from '../ai/prompts/match-analysis.ts';

export type MatchAnalysis = MatchAnalysisResult & {
  id: string;
  applicationId: string;
  resumeId: string | null;
  model: string;
  promptVersion: string;
  usage: { inputTokens: number; outputTokens: number };
  createdAt: Date;
};

export type NewMatchAnalysis = {
  userId: string;
  applicationId: string;
  resumeId: string;
  result: MatchAnalysisResult;
  model: string;
  promptVersion: string;
  inputHash: string;
  inputTokens: number;
  outputTokens: number;
};

export interface MatchAnalysesRepository {
  // null when the application or the CV was deleted while the model was answering.
  create(data: NewMatchAnalysis): Promise<MatchAnalysis | null>;
  listForApplication(applicationId: string): Promise<MatchAnalysis[]>;
  findCached(
    userId: string,
    applicationId: string,
    inputHash: string,
  ): Promise<MatchAnalysis | null>;
}

type MatchAnalysisRow = {
  id: string;
  application_id: string;
  resume_id: string | null;
  result: MatchAnalysisResult;
  model: string;
  prompt_version: string;
  input_tokens: number;
  output_tokens: number;
  created_at: Date;
};

const FOREIGN_KEY_VIOLATION = '23503';

const COLUMNS = `id, application_id, resume_id, result, model, prompt_version,
  input_tokens, output_tokens, created_at`;

const toMatchAnalysis = (row: MatchAnalysisRow): MatchAnalysis => ({
  id: row.id,
  applicationId: row.application_id,
  resumeId: row.resume_id,
  ...row.result,
  model: row.model,
  promptVersion: row.prompt_version,
  usage: { inputTokens: row.input_tokens, outputTokens: row.output_tokens },
  createdAt: row.created_at,
});

export const createMatchAnalysesRepository = (pool: Pool): MatchAnalysesRepository => ({
  async create(data) {
    try {
      const { rows } = await pool.query<MatchAnalysisRow>(
        `INSERT INTO match_analyses
         (user_id, application_id, resume_id, score, result, model, prompt_version,
          input_hash, input_tokens, output_tokens)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ${COLUMNS}`,
        [
          data.userId,
          data.applicationId,
          data.resumeId,
          data.result.score,
          data.result,
          data.model,
          data.promptVersion,
          data.inputHash,
          data.inputTokens,
          data.outputTokens,
        ],
      );

      return toMatchAnalysis(rows[0]);
    } catch (err) {
      if (err instanceof Error && 'code' in err && err.code === FOREIGN_KEY_VIOLATION) {
        return null;
      }
      throw err;
    }
  },

  // Callers check that the application belongs to the user before listing its analyses.
  async listForApplication(applicationId) {
    const { rows } = await pool.query<MatchAnalysisRow>(
      `SELECT ${COLUMNS}
       FROM match_analyses
       WHERE application_id = $1
       ORDER BY created_at DESC, id DESC`,
      [applicationId],
    );

    return rows.map(toMatchAnalysis);
  },

  async findCached(userId, applicationId, inputHash) {
    const { rows } = await pool.query<MatchAnalysisRow>(
      `SELECT ${COLUMNS}
       FROM match_analyses
       WHERE user_id = $1 AND application_id = $2 AND input_hash = $3
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [userId, applicationId, inputHash],
    );

    return rows.length === 0 ? null : toMatchAnalysis(rows[0]);
  },
});
