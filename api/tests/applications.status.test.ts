import './setup.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.ts';
import { pool } from '../src/db/pool.ts';
import { createApplicationsRepository } from '../src/repositories/applications.repository.ts';
import type { ApplicationStatus } from '../src/schemas/applications.schemas.ts';
import { registerAndLogin } from './helpers.ts';

const applications = createApplicationsRepository(pool);

const createApplication = (userId: string, status: ApplicationStatus = 'applied') =>
  applications.create(userId, { company: 'Acme', position: 'Backend Developer', status });

const eventsOf = async (applicationId: string) => {
  const { rows } = await pool.query<{
    from_status: string | null;
    to_status: string;
    note: string | null;
  }>(
    `SELECT from_status, to_status, note
     FROM application_events
     WHERE application_id = $1
     ORDER BY changed_at, id`,
    [applicationId],
  );
  return rows;
};

const changeStatus = (token: string, id: string, body: object) =>
  request(app)
    .post(`/applications/${id}/status`)
    .set('Authorization', `Bearer ${token}`)
    .send(body);

describe('application date when moving to applied', () => {
  const move = async (dates: { existing?: string; sent?: string }, status = 'applied') => {
    const { token, userId } = await registerAndLogin();
    const { id } = await applications.create(userId, {
      company: 'Acme',
      position: 'Backend Developer',
      status: status === 'applied' ? 'saved' : 'applied',
      appliedAt: dates.existing,
    });
    const res = await changeStatus(token, id, { status, appliedAt: dates.sent });
    return res.body.application?.appliedAt ?? res.status;
  };

  it('uses the day sent by the client', async () => {
    assert.equal(await move({ sent: '2026-12-28' }), '2026-12-28');
  });

  it('uses the current UTC day without one', async () => {
    const before = new Date().toISOString().slice(0, 10);
    const date = await move({});
    const after = new Date().toISOString().slice(0, 10);

    assert.ok(date === before || date === after);
  });

  it('keeps a date that was already there', async () => {
    assert.equal(await move({ existing: '2026-12-01', sent: '2026-12-28' }), '2026-12-01');
  });

  it('ignores it for any other status, and rejects an invalid one', async () => {
    assert.equal(await move({ sent: '2026-12-28' }, 'interview'), 200);
    assert.equal(await move({ sent: 'yesterday' }), 400);
  });
});

describe('POST /applications/:id/status', () => {
  it('changes the status and records the event with its note', async () => {
    const { token, userId } = await registerAndLogin();
    const application = await createApplication(userId);

    const res = await changeStatus(token, application.id, {
      status: 'interview',
      note: '  First call with the hiring manager ',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.application.id, application.id);
    assert.equal(res.body.application.status, 'interview');
    assert.ok(new Date(res.body.application.updatedAt) >= application.updatedAt);
    assert.deepEqual(await eventsOf(application.id), [
      { from_status: null, to_status: 'applied', note: null },
      {
        from_status: 'applied',
        to_status: 'interview',
        note: 'First call with the hiring manager',
      },
    ]);
  });

  it('returns 422 for a transition the state machine does not allow', async () => {
    const { token, userId } = await registerAndLogin();
    const application = await createApplication(userId, 'withdrawn');

    const res = await changeStatus(token, application.id, { status: 'applied' });

    assert.equal(res.status, 422);
    assert.equal(res.body.error.message, 'Cannot change status from withdrawn to applied');
    assert.deepEqual(res.body.error.details, { from: 'withdrawn', to: 'applied', allowed: [] });
    assert.equal((await applications.findById(userId, application.id))?.status, 'withdrawn');
    assert.equal((await eventsOf(application.id)).length, 1);
  });

  it('returns 422 when the status does not change', async () => {
    const { token, userId } = await registerAndLogin();
    const application = await createApplication(userId);

    const res = await changeStatus(token, application.id, { status: 'applied' });

    assert.equal(res.status, 422);
    assert.equal((await eventsOf(application.id)).length, 1);
  });

  it('returns 404 for another user application and leaves it unchanged', async () => {
    const owner = await registerAndLogin();
    const other = await registerAndLogin();
    const application = await createApplication(owner.userId);

    const res = await changeStatus(other.token, application.id, { status: 'rejected' });

    assert.equal(res.status, 404);
    assert.equal(res.body.error.message, 'Application not found');
    assert.equal((await applications.findById(owner.userId, application.id))?.status, 'applied');
    assert.equal((await eventsOf(application.id)).length, 1);
  });

  it('returns 404 for an id that does not exist', async () => {
    const { token } = await registerAndLogin();

    const res = await changeStatus(token, '999999999999', { status: 'applied' });

    assert.equal(res.status, 404);
  });

  it('returns 400 for a malformed id', async () => {
    const { token } = await registerAndLogin();

    const res = await changeStatus(token, 'abc', { status: 'applied' });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, 'Invalid request parameters');
  });

  it('returns 400 for an unknown status or an empty note', async () => {
    const { token, userId } = await registerAndLogin();
    const application = await createApplication(userId);

    const unknown = await changeStatus(token, application.id, { status: 'ghosted' });
    const emptyNote = await changeStatus(token, application.id, { status: 'offer', note: '   ' });

    assert.equal(unknown.status, 400);
    assert.ok(unknown.body.error.details.status);
    assert.equal(emptyNote.status, 400);
    assert.ok(emptyNote.body.error.details.note);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).post('/applications/1/status').send({ status: 'applied' });

    assert.equal(res.status, 401);
  });

  it('applies only one of several concurrent changes from the same status', async () => {
    const { token, userId } = await registerAndLogin();
    const application = await createApplication(userId);
    // Both targets are final, so once one request wins no other change is valid:
    // the rest must fail with 409 (lost the race) or 422 (read the new status).
    const targets: ApplicationStatus[] = Array.from({ length: 8 }, (_, i) =>
      i % 2 === 0 ? 'rejected' : 'withdrawn',
    );

    const responses = await Promise.all(
      targets.map((status) => changeStatus(token, application.id, { status })),
    );

    const succeeded = responses.filter((res) => res.status === 200);
    const failed = responses.filter((res) => res.status !== 200);
    assert.equal(succeeded.length, 1);
    for (const res of failed) {
      assert.ok([409, 422].includes(res.status), `unexpected status ${res.status}`);
    }

    const winner = succeeded[0].body.application.status;
    assert.equal((await applications.findById(userId, application.id))?.status, winner);
    assert.deepEqual(
      (await eventsOf(application.id)).map((event) => [event.from_status, event.to_status]),
      [
        [null, 'applied'],
        ['applied', winner],
      ],
    );
  });
});
