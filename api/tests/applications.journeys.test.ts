import './setup.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.ts';
import { pool } from '../src/db/pool.ts';
import { createApplicationsRepository } from '../src/repositories/applications.repository.ts';
import { registerAndLogin } from './helpers.ts';

const applications = createApplicationsRepository(pool);

const createApplication = (userId: string, company = 'Acme') =>
  applications.create(userId, { company, position: 'Backend Developer', status: 'saved' });

const addAnalysis = (userId: string, applicationId: string, score: number, daysAgo: number) =>
  pool.query(
    `INSERT INTO match_analyses
       (user_id, application_id, score, result, model, prompt_version, input_hash,
        input_tokens, output_tokens, created_at)
     VALUES ($1, $2, $3, '{}', 'test', 'test', $4, 0, 0, now() - $5 * interval '1 day')`,
    [userId, applicationId, score, `hash-${score}`, daysAgo],
  );

const getJourneys = (token: string) =>
  request(app).get('/applications/journeys').set('Authorization', `Bearer ${token}`);

describe('GET /applications/journeys', () => {
  it('returns every application, newest first, with its own events oldest first', async () => {
    const { token, userId } = await registerAndLogin();
    const first = await createApplication(userId, 'First');
    const second = await createApplication(userId, 'Second');
    await applications.changeStatus(userId, first.id, {
      from: 'saved',
      to: 'applied',
      note: 'Sent',
    });

    const res = await getJourneys(token);

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.items.map((item: { applicationId: string; events: Record<string, unknown>[] }) => [
        item.applicationId,
        item.events.map(({ fromStatus, toStatus, note }) => [fromStatus, toStatus, note]),
      ]),
      [
        [second.id, [[null, 'saved', null]]],
        [
          first.id,
          [
            [null, 'saved', null],
            ['saved', 'applied', 'Sent'],
          ],
        ],
      ],
    );
  });

  it('gives the score of the newest analysis, and null without one', async () => {
    const { token, userId } = await registerAndLogin();
    const analyzed = await createApplication(userId);
    const plain = await createApplication(userId);
    await addAnalysis(userId, analyzed.id, 40, 2);
    await addAnalysis(userId, analyzed.id, 75, 1);
    await addAnalysis(userId, analyzed.id, 60, 3);

    const res = await getJourneys(token);

    const scores = Object.fromEntries(
      res.body.items.map((item: { applicationId: string; latestScore: number | null }) => [
        item.applicationId,
        item.latestScore,
      ]),
    );
    assert.deepEqual(scores, { [analyzed.id]: 75, [plain.id]: null });
  });

  it("does not include another user's applications", async () => {
    const owner = await registerAndLogin();
    const other = await registerAndLogin();
    await createApplication(owner.userId);

    const res = await getJourneys(other.token);

    assert.deepEqual(res.body, { items: [] });
  });

  it('requires a token', async () => {
    const res = await request(app).get('/applications/journeys');

    assert.equal(res.status, 401);
  });

  it('keeps only the newest applications when there are more than the limit', async () => {
    const { userId } = await registerAndLogin();
    await createApplication(userId, 'Old');
    const newest = await createApplication(userId, 'New');

    const journeys = await applications.listJourneys(userId, 1);

    assert.deepEqual(
      journeys.map(({ applicationId }) => applicationId),
      [newest.id],
    );
  });
});
