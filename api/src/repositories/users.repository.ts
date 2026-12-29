import type { Pool } from 'pg';

export type User = {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
};

export type NewUser = {
  email: string;
  passwordHash: string;
  name: string;
};

export type UserCredentials = {
  user: User;
  passwordHash: string;
};

export interface UsersRepository {
  create(data: NewUser): Promise<User | null>;
  findCredentialsByEmail(email: string): Promise<UserCredentials | null>;
  findById(id: string): Promise<User | null>;
  findDemo(): Promise<User | null>;
  findPasswordHash(id: string): Promise<string | null>;
  // Everything the user owns goes with them: every table has ON DELETE CASCADE.
  // The demo account is never deleted.
  delete(id: string): Promise<boolean>;
}

type UserRow = {
  id: string;
  email: string;
  name: string;
  created_at: Date;
};

const UNIQUE_VIOLATION = '23505';

const toUser = (row: UserRow): User => ({
  id: row.id,
  email: row.email,
  name: row.name,
  createdAt: row.created_at,
});

export const createUsersRepository = (pool: Pool): UsersRepository => ({
  async create({ email, passwordHash, name }) {
    try {
      const { rows } = await pool.query<UserRow>(
        `INSERT INTO users (email, password_hash, name)
         VALUES ($1, $2, $3)
         RETURNING id, email, name, created_at`,
        [email, passwordHash, name],
      );
      return toUser(rows[0]);
    } catch (err) {
      if (err instanceof Error && 'code' in err && err.code === UNIQUE_VIOLATION) {
        return null;
      }
      throw err;
    }
  },

  async findCredentialsByEmail(email) {
    const { rows } = await pool.query<UserRow & { password_hash: string }>(
      `SELECT id, email, name, created_at, password_hash
       FROM users
       WHERE lower(email) = lower($1)`,
      [email],
    );

    if (rows.length === 0) {
      return null;
    }

    return { user: toUser(rows[0]), passwordHash: rows[0].password_hash };
  },

  async findById(id) {
    const { rows } = await pool.query<UserRow>(
      `SELECT id, email, name, created_at
       FROM users
       WHERE id = $1`,
      [id],
    );

    return rows.length === 0 ? null : toUser(rows[0]);
  },

  async findPasswordHash(id) {
    const { rows } = await pool.query<{ password_hash: string }>(
      `SELECT password_hash
       FROM users
       WHERE id = $1`,
      [id],
    );

    return rows[0]?.password_hash ?? null;
  },

  async delete(id) {
    const { rowCount } = await pool.query(
      `DELETE FROM users
       WHERE id = $1 AND NOT is_demo`,
      [id],
    );

    return rowCount === 1;
  },

  async findDemo() {
    const { rows } = await pool.query<UserRow>(
      `SELECT id, email, name, created_at
       FROM users
       WHERE is_demo`,
    );

    return rows.length === 0 ? null : toUser(rows[0]);
  },
});
