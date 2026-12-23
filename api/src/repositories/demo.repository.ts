import type { Pool } from 'pg';
import type { DemoData } from '../demo/demo-data.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export type DemoSeed = {
  data: DemoData;
  passwordHash: string;
  analysisModel: string;
  promptVersion: string;
  now: Date;
};

// Rebuilds the demo account in one transaction, so visitors see the old data or the new data,
// never half of it. The user row is kept, which keeps demo tokens already issued valid.
export const replaceDemoData = async (
  pool: Pool,
  { data, passwordHash, analysisModel, promptVersion, now }: DemoSeed,
): Promise<string> => {
  const daysBefore = (days: number) => new Date(now.getTime() - days * DAY_MS);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const user = await client.query<{ id: string }>(
      `INSERT INTO users (email, password_hash, name, is_demo)
       VALUES ($1, $2, $3, true)
       ON CONFLICT (is_demo) WHERE is_demo
       DO UPDATE SET email = $1, password_hash = $2, name = $3, updated_at = now()
       RETURNING id`,
      [data.user.email, passwordHash, data.user.name],
    );
    const userId = user.rows[0].id;

    // Events and analyses go with their application (ON DELETE CASCADE).
    await client.query('DELETE FROM applications WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM resumes WHERE user_id = $1', [userId]);

    const firstDay = Math.max(...data.applications.map((a) => a.events[0].daysAgo));
    const resume = await client.query<{ id: string }>(
      `INSERT INTO resumes (user_id, title, content, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $4)
       RETURNING id`,
      [userId, data.resume.title, data.resume.content, daysBefore(firstDay)],
    );

    for (const application of data.applications) {
      const first = application.events[0];
      const last = application.events.at(-1) ?? first;
      const applied = application.events.find((event) => event.to === 'applied');

      const inserted = await client.query<{ id: string }>(
        `INSERT INTO applications
           (user_id, company, position, job_description, platform, work_mode, status,
            applied_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          userId,
          application.company,
          application.position,
          application.jobDescription,
          application.platform,
          application.workMode,
          last.to,
          applied ? daysBefore(applied.daysAgo).toISOString().slice(0, 10) : null,
          daysBefore(first.daysAgo),
          daysBefore(last.daysAgo),
        ],
      );
      const applicationId = inserted.rows[0].id;

      let from: string | null = null;
      for (const event of application.events) {
        await client.query(
          `INSERT INTO application_events
             (application_id, from_status, to_status, note, changed_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [applicationId, from, event.to, event.note ?? null, daysBefore(event.daysAgo)],
        );
        from = event.to;
      }

      if (application.analysis) {
        await client.query(
          `INSERT INTO match_analyses
             (user_id, application_id, resume_id, score, result, model, prompt_version,
              input_hash, input_tokens, output_tokens, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'sample', 0, 0, $8)`,
          [
            userId,
            applicationId,
            resume.rows[0].id,
            application.analysis.score,
            application.analysis,
            analysisModel,
            promptVersion,
            daysBefore(first.daysAgo),
          ],
        );
      }
    }

    await client.query('COMMIT');
    return userId;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
