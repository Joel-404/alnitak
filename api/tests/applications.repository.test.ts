import './setup.ts';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db/pool.ts';
import { createApplicationsRepository } from '../src/repositories/applications.repository.ts';
import { createUsersRepository } from '../src/repositories/users.repository.ts';

const applications = createApplicationsRepository(pool);
const users = createUsersRepository(pool);

const createUser = async () => {
  const user = await users.create({
    email: `user-${randomUUID()}@example.com`,
    passwordHash: 'not-a-real-hash',
    name: 'Joel',
  });
  assert.ok(user);
  return user.id;
};

const eventsOf = async (applicationId: string) => {
  const { rows } = await pool.query<{ from_status: string | null; to_status: string }>(
    `SELECT from_status, to_status
     FROM application_events
     WHERE application_id = $1
     ORDER BY changed_at, id`,
    [applicationId],
  );
  return rows;
};

describe('applications repository', () => {
  describe('create', () => {
    it('stores the application with defaults and records the first status event', async () => {
      const userId = await createUser();

      const app = await applications.create(userId, {
        company: 'Anthropic',
        position: 'Software Engineer',
        status: 'saved',
      });

      assert.match(app.id, /^\d+$/);
      assert.equal(app.company, 'Anthropic');
      assert.equal(app.status, 'saved');
      assert.equal(app.jobUrl, null);
      assert.equal(app.workMode, null);
      assert.equal(app.appliedAt, null);
      assert.ok(app.createdAt instanceof Date);
      assert.deepEqual(await eventsOf(app.id), [{ from_status: null, to_status: 'saved' }]);
    });

    it('returns applied_at as the same calendar date that was stored', async () => {
      const userId = await createUser();

      const app = await applications.create(userId, {
        company: 'Acme',
        position: 'Backend Developer',
        status: 'applied',
        appliedAt: '2026-12-01',
        workMode: 'remote',
      });

      assert.equal(app.appliedAt, '2026-12-01');
      assert.equal(app.workMode, 'remote');
      assert.deepEqual(await eventsOf(app.id), [{ from_status: null, to_status: 'applied' }]);
    });

    it('rejects an invalid status without storing anything', async () => {
      const userId = await createUser();
      const before = await applications.list(userId, { limit: 100, offset: 0 });

      await assert.rejects(
        applications.create(userId, {
          company: 'Acme',
          position: 'Backend Developer',
          status: 'ghosted' as never,
        }),
      );

      const after = await applications.list(userId, { limit: 100, offset: 0 });
      assert.equal(after.total, before.total);
    });
  });

  describe('findById', () => {
    it('returns the application for its owner', async () => {
      const userId = await createUser();
      const created = await applications.create(userId, {
        company: 'Acme',
        position: 'Dev',
        status: 'saved',
      });

      const found = await applications.findById(userId, created.id);

      assert.deepEqual(found, created);
    });

    it('returns null for another user', async () => {
      const owner = await createUser();
      const stranger = await createUser();
      const created = await applications.create(owner, {
        company: 'Acme',
        position: 'Dev',
        status: 'saved',
      });

      assert.equal(await applications.findById(stranger, created.id), null);
    });
  });

  describe('list', () => {
    it('returns only the owner applications, newest first, with the total', async () => {
      const userId = await createUser();
      const other = await createUser();
      await applications.create(other, { company: 'Other', position: 'Dev', status: 'saved' });
      const first = await applications.create(userId, {
        company: 'A',
        position: 'Dev',
        status: 'saved',
      });
      const second = await applications.create(userId, {
        company: 'B',
        position: 'Dev',
        status: 'applied',
      });
      const third = await applications.create(userId, {
        company: 'C',
        position: 'Dev',
        status: 'saved',
      });

      const page = await applications.list(userId, { limit: 20, offset: 0 });

      assert.equal(page.total, 3);
      assert.deepEqual(
        page.items.map((a) => a.id),
        [third.id, second.id, first.id],
      );
    });

    it('filters by status', async () => {
      const userId = await createUser();
      await applications.create(userId, { company: 'A', position: 'Dev', status: 'saved' });
      const applied = await applications.create(userId, {
        company: 'B',
        position: 'Dev',
        status: 'applied',
      });

      const page = await applications.list(userId, { status: 'applied', limit: 20, offset: 0 });

      assert.equal(page.total, 1);
      assert.deepEqual(
        page.items.map((a) => a.id),
        [applied.id],
      );
    });

    it('paginates with limit and offset and keeps the full total', async () => {
      const userId = await createUser();
      const created = [];
      for (const company of ['A', 'B', 'C', 'D', 'E']) {
        created.push(
          await applications.create(userId, { company, position: 'Dev', status: 'saved' }),
        );
      }
      const newestFirst = created.map((a) => a.id).reverse();

      const page = await applications.list(userId, { limit: 2, offset: 2 });
      const beyond = await applications.list(userId, { limit: 2, offset: 10 });

      assert.equal(page.total, 5);
      assert.deepEqual(
        page.items.map((a) => a.id),
        newestFirst.slice(2, 4),
      );
      assert.equal(beyond.total, 5);
      assert.deepEqual(beyond.items, []);
    });
  });

  describe('update', () => {
    it('changes only the given fields and refreshes updated_at', async () => {
      const userId = await createUser();
      const created = await applications.create(userId, {
        company: 'Acme',
        position: 'Dev',
        platform: 'LinkedIn',
        status: 'saved',
      });

      const updated = await applications.update(userId, created.id, {
        position: 'Senior Dev',
        appliedAt: '2026-12-10',
      });

      assert.ok(updated);
      assert.equal(updated.position, 'Senior Dev');
      assert.equal(updated.appliedAt, '2026-12-10');
      assert.equal(updated.company, 'Acme');
      assert.equal(updated.platform, 'LinkedIn');
      assert.equal(updated.status, 'saved');
      assert.ok(updated.updatedAt > created.updatedAt);
    });

    it('clears an optional field when it is set to null', async () => {
      const userId = await createUser();
      const created = await applications.create(userId, {
        company: 'Acme',
        position: 'Dev',
        platform: 'LinkedIn',
        status: 'saved',
      });

      const updated = await applications.update(userId, created.id, { platform: null });

      assert.equal(updated?.platform, null);
    });

    it('returns null and changes nothing for another user', async () => {
      const owner = await createUser();
      const stranger = await createUser();
      const created = await applications.create(owner, {
        company: 'Acme',
        position: 'Dev',
        status: 'saved',
      });

      const result = await applications.update(stranger, created.id, { company: 'Hijacked' });

      assert.equal(result, null);
      assert.equal((await applications.findById(owner, created.id))?.company, 'Acme');
    });
  });

  describe('delete', () => {
    it('removes the application and its events', async () => {
      const userId = await createUser();
      const created = await applications.create(userId, {
        company: 'Acme',
        position: 'Dev',
        status: 'saved',
      });

      assert.equal(await applications.delete(userId, created.id), true);
      assert.equal(await applications.findById(userId, created.id), null);
      assert.deepEqual(await eventsOf(created.id), []);
    });

    it('returns false and keeps the application for another user', async () => {
      const owner = await createUser();
      const stranger = await createUser();
      const created = await applications.create(owner, {
        company: 'Acme',
        position: 'Dev',
        status: 'saved',
      });

      assert.equal(await applications.delete(stranger, created.id), false);
      assert.ok(await applications.findById(owner, created.id));
    });
  });

  describe('changeStatus', () => {
    it('updates the status and records the event in one step', async () => {
      const userId = await createUser();
      const app = await applications.create(userId, {
        company: 'Acme',
        position: 'Backend Developer',
        status: 'applied',
      });

      const updated = await applications.changeStatus(userId, app.id, {
        from: 'applied',
        to: 'interview',
        note: 'Phone screen',
      });

      assert.equal(updated?.status, 'interview');
      assert.ok(updated && updated.updatedAt >= app.updatedAt);
      assert.deepEqual(await eventsOf(app.id), [
        { from_status: null, to_status: 'applied' },
        { from_status: 'applied', to_status: 'interview' },
      ]);
    });

    it('returns null and records nothing when the status is no longer `from`', async () => {
      const userId = await createUser();
      const app = await applications.create(userId, {
        company: 'Acme',
        position: 'Backend Developer',
        status: 'applied',
      });

      const updated = await applications.changeStatus(userId, app.id, {
        from: 'saved',
        to: 'applied',
      });

      assert.equal(updated, null);
      assert.equal((await applications.findById(userId, app.id))?.status, 'applied');
      assert.equal((await eventsOf(app.id)).length, 1);
    });

    it('returns null and changes nothing for another user', async () => {
      const ownerId = await createUser();
      const otherId = await createUser();
      const app = await applications.create(ownerId, {
        company: 'Acme',
        position: 'Backend Developer',
        status: 'applied',
      });

      const updated = await applications.changeStatus(otherId, app.id, {
        from: 'applied',
        to: 'rejected',
      });

      assert.equal(updated, null);
      assert.equal((await applications.findById(ownerId, app.id))?.status, 'applied');
      assert.equal((await eventsOf(app.id)).length, 1);
    });

    it('lets only one of two concurrent changes from the same status succeed', async () => {
      const userId = await createUser();
      const app = await applications.create(userId, {
        company: 'Acme',
        position: 'Backend Developer',
        status: 'applied',
      });

      const results = await Promise.all([
        applications.changeStatus(userId, app.id, { from: 'applied', to: 'interview' }),
        applications.changeStatus(userId, app.id, { from: 'applied', to: 'rejected' }),
      ]);

      const winners = results.filter((result) => result !== null);
      assert.equal(winners.length, 1);
      assert.deepEqual(await eventsOf(app.id), [
        { from_status: null, to_status: 'applied' },
        { from_status: 'applied', to_status: winners[0]?.status },
      ]);
    });
  });

  describe('listEvents', () => {
    it('returns the timeline oldest first', async () => {
      const userId = await createUser();
      const app = await applications.create(userId, {
        company: 'Acme',
        position: 'Backend Developer',
        status: 'saved',
      });
      await applications.changeStatus(userId, app.id, { from: 'saved', to: 'applied' });
      await applications.changeStatus(userId, app.id, {
        from: 'applied',
        to: 'interview',
        note: 'Phone screen',
      });

      const events = await applications.listEvents(userId, app.id);

      assert.deepEqual(
        events.map(({ fromStatus, toStatus, note }) => ({ fromStatus, toStatus, note })),
        [
          { fromStatus: null, toStatus: 'saved', note: null },
          { fromStatus: 'saved', toStatus: 'applied', note: null },
          { fromStatus: 'applied', toStatus: 'interview', note: 'Phone screen' },
        ],
      );
      assert.match(events[0].id, /^\d+$/);
      assert.ok(events[0].changedAt instanceof Date);
    });

    it('returns an empty list for another user', async () => {
      const ownerId = await createUser();
      const otherId = await createUser();
      const app = await applications.create(ownerId, {
        company: 'Acme',
        position: 'Backend Developer',
        status: 'saved',
      });

      assert.deepEqual(await applications.listEvents(otherId, app.id), []);
    });
  });
});
