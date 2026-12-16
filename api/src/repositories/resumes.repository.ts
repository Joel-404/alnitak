import type { Pool } from 'pg';

export type Resume = {
  id: string;
  title: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
};

// The list leaves out the full text: a CV can be 30,000 characters.
export type ResumeSummary = Omit<Resume, 'content'> & { contentLength: number };

export type ResumeChanges = Partial<Pick<Resume, 'title' | 'content'>>;

export interface ResumesRepository {
  create(userId: string, data: Pick<Resume, 'title' | 'content'>): Promise<Resume>;
  list(userId: string): Promise<ResumeSummary[]>;
  findById(userId: string, id: string): Promise<Resume | null>;
  update(userId: string, id: string, changes: ResumeChanges): Promise<Resume | null>;
  delete(userId: string, id: string): Promise<boolean>;
}

type ResumeRow = {
  id: string;
  title: string;
  content: string;
  created_at: Date;
  updated_at: Date;
};

const COLUMNS = 'id, title, content, created_at, updated_at';

const toResume = (row: ResumeRow): Resume => ({
  id: row.id,
  title: row.title,
  content: row.content,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const createResumesRepository = (pool: Pool): ResumesRepository => ({
  async create(userId, { title, content }) {
    const { rows } = await pool.query<ResumeRow>(
      `INSERT INTO resumes (user_id, title, content)
       VALUES ($1, $2, $3)
       RETURNING ${COLUMNS}`,
      [userId, title, content],
    );

    return toResume(rows[0]);
  },

  async list(userId) {
    const { rows } = await pool.query<Omit<ResumeRow, 'content'> & { content_length: number }>(
      `SELECT id, title, char_length(content) AS content_length, created_at, updated_at
       FROM resumes
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC`,
      [userId],
    );

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      contentLength: row.content_length,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  },

  async findById(userId, id) {
    const { rows } = await pool.query<ResumeRow>(
      `SELECT ${COLUMNS}
       FROM resumes
       WHERE id = $1 AND user_id = $2`,
      [id, userId],
    );

    return rows.length === 0 ? null : toResume(rows[0]);
  },

  async update(userId, id, { title, content }) {
    // COALESCE keeps the current value for a field that was not sent.
    const { rows } = await pool.query<ResumeRow>(
      `UPDATE resumes
       SET title = COALESCE($3, title),
           content = COALESCE($4, content),
           updated_at = now()
       WHERE id = $1 AND user_id = $2
       RETURNING ${COLUMNS}`,
      [id, userId, title ?? null, content ?? null],
    );

    return rows.length === 0 ? null : toResume(rows[0]);
  },

  async delete(userId, id) {
    const { rowCount } = await pool.query(
      `DELETE FROM resumes
       WHERE id = $1 AND user_id = $2`,
      [id, userId],
    );

    return rowCount === 1;
  },
});
