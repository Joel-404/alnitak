import type { Pool } from 'pg';
import type { ApplicationStatus, WorkMode } from '../schemas/applications.schemas.ts';

export type Application = {
  id: string;
  company: string;
  position: string;
  jobUrl: string | null;
  jobDescription: string | null;
  platform: string | null;
  workMode: WorkMode | null;
  status: ApplicationStatus;
  appliedAt: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type EditableFields = {
  company: string;
  position: string;
  jobUrl: string | null;
  jobDescription: string | null;
  platform: string | null;
  workMode: WorkMode | null;
  appliedAt: string | null;
};

export type NewApplication = Pick<EditableFields, 'company' | 'position'> &
  Partial<Omit<EditableFields, 'company' | 'position'>> & { status: ApplicationStatus };

export type ApplicationChanges = Partial<EditableFields>;

export type ListOptions = {
  status?: ApplicationStatus;
  limit: number;
  offset: number;
};

export type ApplicationPage = {
  items: Application[];
  total: number;
};

export type ApplicationEvent = {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  note: string | null;
  changedAt: Date;
};

// What happened to one application, in the shape the board and the sky map draw.
export type ApplicationJourney = {
  applicationId: string;
  // Score of the newest analysis, null when there is none.
  latestScore: number | null;
  events: ApplicationEvent[];
};

export type StatusChange = {
  from: ApplicationStatus;
  to: ApplicationStatus;
  note?: string;
  // Fills the application date if it is empty.
  appliedAt?: string;
};

export interface ApplicationsRepository {
  create(userId: string, data: NewApplication): Promise<Application>;
  findById(userId: string, id: string): Promise<Application | null>;
  list(userId: string, options: ListOptions): Promise<ApplicationPage>;
  update(userId: string, id: string, changes: ApplicationChanges): Promise<Application | null>;
  delete(userId: string, id: string): Promise<boolean>;
  changeStatus(userId: string, id: string, change: StatusChange): Promise<Application | null>;
  listEvents(userId: string, id: string): Promise<ApplicationEvent[]>;
  listJourneys(userId: string, limit: number): Promise<ApplicationJourney[]>;
}

type ApplicationRow = {
  id: string;
  company: string;
  position: string;
  job_url: string | null;
  job_description: string | null;
  platform: string | null;
  work_mode: WorkMode | null;
  status: ApplicationStatus;
  applied_at: string | null;
  created_at: Date;
  updated_at: Date;
};

type ApplicationEventRow = {
  id: string;
  from_status: ApplicationStatus | null;
  to_status: ApplicationStatus;
  note: string | null;
  changed_at: Date;
};

// applied_at is a DATE. pg would turn it into a JS Date at local midnight,
// which can shift the day depending on the server time zone, so it is read as text.
const COLUMNS = `id, company, position, job_url, job_description, platform, work_mode,
  status, applied_at::text AS applied_at, created_at, updated_at`;

// Fixed map from API field to column. Column names never come from the request.
const EDITABLE_COLUMNS: Record<keyof EditableFields, string> = {
  company: 'company',
  position: 'position',
  jobUrl: 'job_url',
  jobDescription: 'job_description',
  platform: 'platform',
  workMode: 'work_mode',
  appliedAt: 'applied_at',
};

const toApplication = (row: ApplicationRow): Application => ({
  id: row.id,
  company: row.company,
  position: row.position,
  jobUrl: row.job_url,
  jobDescription: row.job_description,
  platform: row.platform,
  workMode: row.work_mode,
  status: row.status,
  appliedAt: row.applied_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toApplicationEvent = (row: ApplicationEventRow): ApplicationEvent => ({
  id: row.id,
  fromStatus: row.from_status,
  toStatus: row.to_status,
  note: row.note,
  changedAt: row.changed_at,
});

export const createApplicationsRepository = (pool: Pool): ApplicationsRepository => {
  const findById = async (userId: string, id: string): Promise<Application | null> => {
    const { rows } = await pool.query<ApplicationRow>(
      `SELECT ${COLUMNS}
       FROM applications
       WHERE id = $1 AND user_id = $2`,
      [id, userId],
    );

    return rows.length === 0 ? null : toApplication(rows[0]);
  };

  return {
    async create(userId, data) {
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        const { rows } = await client.query<ApplicationRow>(
          `INSERT INTO applications
             (user_id, company, position, job_url, job_description, platform, work_mode, status, applied_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING ${COLUMNS}`,
          [
            userId,
            data.company,
            data.position,
            data.jobUrl ?? null,
            data.jobDescription ?? null,
            data.platform ?? null,
            data.workMode ?? null,
            data.status,
            data.appliedAt ?? null,
          ],
        );

        await client.query(
          `INSERT INTO application_events (application_id, from_status, to_status)
           VALUES ($1, NULL, $2)`,
          [rows[0].id, rows[0].status],
        );

        await client.query('COMMIT');
        return toApplication(rows[0]);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    findById,

    async list(userId, { status, limit, offset }) {
      const filter = `WHERE user_id = $1 AND ($2::text IS NULL OR status = $2)`;
      const params = [userId, status ?? null];

      const [items, count] = await Promise.all([
        pool.query<ApplicationRow>(
          `SELECT ${COLUMNS}
           FROM applications
           ${filter}
           ORDER BY created_at DESC, id DESC
           LIMIT $3 OFFSET $4`,
          [...params, limit, offset],
        ),
        pool.query<{ total: string }>(
          `SELECT count(*) AS total
           FROM applications
           ${filter}`,
          params,
        ),
      ]);

      return { items: items.rows.map(toApplication), total: Number(count.rows[0].total) };
    },

    // Two queries whatever the number of applications, instead of one per application.
    async listJourneys(userId, limit) {
      const { rows: applications } = await pool.query<{ id: string; score: number | null }>(
        `SELECT a.id, latest.score
         FROM applications a
         LEFT JOIN LATERAL (
           SELECT score
           FROM match_analyses
           WHERE application_id = a.id
           ORDER BY created_at DESC, id DESC
           LIMIT 1
         ) latest ON true
         WHERE a.user_id = $1
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT $2`,
        [userId, limit],
      );

      const { rows: events } = await pool.query<ApplicationEventRow & { application_id: string }>(
        `SELECT id, application_id, from_status, to_status, note, changed_at
         FROM application_events
         WHERE application_id = ANY($1::bigint[])
         ORDER BY changed_at, id`,
        [applications.map(({ id }) => id)],
      );

      const byApplication = Map.groupBy(events, (event) => event.application_id);

      return applications.map(({ id, score }) => ({
        applicationId: id,
        latestScore: score,
        events: (byApplication.get(id) ?? []).map(toApplicationEvent),
      }));
    },

    async update(userId, id, changes) {
      const assignments: string[] = [];
      const values: unknown[] = [];

      for (const [field, column] of Object.entries(EDITABLE_COLUMNS)) {
        const value = changes[field as keyof EditableFields];
        if (value !== undefined) {
          values.push(value);
          assignments.push(`${column} = $${values.length}`);
        }
      }

      if (assignments.length === 0) {
        return findById(userId, id);
      }

      values.push(id, userId);
      const { rows } = await pool.query<ApplicationRow>(
        `UPDATE applications
         SET ${assignments.join(', ')}, updated_at = now()
         WHERE id = $${values.length - 1} AND user_id = $${values.length}
         RETURNING ${COLUMNS}`,
        values,
      );

      return rows.length === 0 ? null : toApplication(rows[0]);
    },

    async delete(userId, id) {
      const { rowCount } = await pool.query(
        `DELETE FROM applications
         WHERE id = $1 AND user_id = $2`,
        [id, userId],
      );

      return rowCount === 1;
    },

    // Compare-and-set: the update only applies while the status is still `from`.
    // A concurrent change to the same row waits for the row lock, then matches no row,
    // so two requests can never both move the status away from the same value.
    async changeStatus(userId, id, { from, to, note, appliedAt }) {
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        const { rows } = await client.query<ApplicationRow>(
          `UPDATE applications
           SET status = $3, applied_at = COALESCE(applied_at, $5), updated_at = now()
           WHERE id = $1 AND user_id = $2 AND status = $4
           RETURNING ${COLUMNS}`,
          [id, userId, to, from, appliedAt ?? null],
        );

        if (rows.length === 0) {
          await client.query('ROLLBACK');
          return null;
        }

        await client.query(
          `INSERT INTO application_events (application_id, from_status, to_status, note)
           VALUES ($1, $2, $3, $4)`,
          [id, from, to, note ?? null],
        );

        await client.query('COMMIT');
        return toApplication(rows[0]);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    // The join on applications scopes the history to its owner: another user's id
    // returns an empty list, never someone else's events.
    async listEvents(userId, id) {
      const { rows } = await pool.query<ApplicationEventRow>(
        `SELECT e.id, e.from_status, e.to_status, e.note, e.changed_at
         FROM application_events e
         JOIN applications a ON a.id = e.application_id
         WHERE a.id = $1 AND a.user_id = $2
         ORDER BY e.changed_at, e.id`,
        [id, userId],
      );

      return rows.map(toApplicationEvent);
    },
  };
};
