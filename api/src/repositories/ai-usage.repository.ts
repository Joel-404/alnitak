import type { Pool } from 'pg';

export type AiUsage = {
  analyses: number;
  inputTokens: number;
  outputTokens: number;
};

// Days are UTC dates as text, such as 2026-12-28.
export interface AiUsageRepository {
  // Takes one call from the day's quota. false when none is left.
  reserve(userId: string, day: string, limit: number): Promise<boolean>;
  // Gives a call back when the provider never answered, so it cost nothing.
  release(userId: string, day: string): Promise<void>;
  addTokens(
    userId: string,
    day: string,
    usage: { inputTokens: number; outputTokens: number },
  ): Promise<void>;
  since(userId: string, day: string): Promise<AiUsage>;
}

export const createAiUsageRepository = (pool: Pool): AiUsageRepository => ({
  // One statement checks and adds. PostgreSQL locks the row while it runs, so of many requests
  // at the same moment exactly `limit` get a row back. Reading first and adding later would let
  // all of them through.
  async reserve(userId, day, limit) {
    const { rowCount } = await pool.query(
      `INSERT INTO ai_usage (user_id, day, calls)
       VALUES ($1, $2, 1)
       ON CONFLICT (user_id, day)
       DO UPDATE SET calls = ai_usage.calls + 1
       WHERE ai_usage.calls < $3
       RETURNING calls`,
      [userId, day, limit],
    );

    return rowCount === 1;
  },

  async release(userId, day) {
    await pool.query(
      `UPDATE ai_usage
       SET calls = calls - 1
       WHERE user_id = $1 AND day = $2 AND calls > 0`,
      [userId, day],
    );
  },

  async addTokens(userId, day, { inputTokens, outputTokens }) {
    await pool.query(
      `UPDATE ai_usage
       SET input_tokens = input_tokens + $3, output_tokens = output_tokens + $4
       WHERE user_id = $1 AND day = $2`,
      [userId, day, inputTokens, outputTokens],
    );
  },

  async since(userId, day) {
    const { rows } = await pool.query<Record<'calls' | 'input_tokens' | 'output_tokens', string>>(
      `SELECT COALESCE(sum(calls), 0) AS calls,
              COALESCE(sum(input_tokens), 0) AS input_tokens,
              COALESCE(sum(output_tokens), 0) AS output_tokens
       FROM ai_usage
       WHERE user_id = $1 AND day >= $2`,
      [userId, day],
    );

    return {
      analyses: Number(rows[0].calls),
      inputTokens: Number(rows[0].input_tokens),
      outputTokens: Number(rows[0].output_tokens),
    };
  },
});
