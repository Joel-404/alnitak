import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type {
  Application,
  ApplicationsRepository,
  StatusChange,
} from '../src/repositories/applications.repository.ts';
import {
  canTransition,
  createApplicationStatusService,
  STATUS_TRANSITIONS,
} from '../src/services/application-status.service.ts';
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from '../src/schemas/applications.schemas.ts';
import { HttpError } from '../src/utils/http-error.ts';

type FakeRepository = Pick<ApplicationsRepository, 'findById' | 'changeStatus' | 'listEvents'>;

const createFakeRepository = (initial: { userId: string; status: ApplicationStatus }) => {
  const application: Application = {
    id: '1',
    company: 'Acme',
    position: 'Backend Developer',
    jobUrl: null,
    jobDescription: null,
    platform: null,
    workMode: null,
    status: initial.status,
    appliedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const changes: StatusChange[] = [];

  const repository: FakeRepository = {
    async findById(userId, id) {
      return userId === initial.userId && id === application.id ? { ...application } : null;
    },

    async changeStatus(userId, id, change) {
      if (
        userId !== initial.userId ||
        id !== application.id ||
        application.status !== change.from
      ) {
        return null;
      }
      application.status = change.to;
      changes.push(change);
      return { ...application };
    },

    async listEvents(userId, id) {
      if (userId !== initial.userId || id !== application.id) {
        return [];
      }
      return changes.map((change, index) => ({
        id: String(index + 1),
        fromStatus: change.from,
        toStatus: change.to,
        note: change.note ?? null,
        changedAt: new Date(),
      }));
    },
  };

  return { repository, application, changes };
};

const assertHttpError = (status: number) => (err: unknown) => {
  assert.ok(err instanceof HttpError);
  assert.equal(err.status, status);
  return true;
};

describe('STATUS_TRANSITIONS', () => {
  it('defines every status and only points to known statuses', () => {
    assert.deepEqual(Object.keys(STATUS_TRANSITIONS).sort(), [...APPLICATION_STATUSES].sort());

    for (const targets of Object.values(STATUS_TRANSITIONS)) {
      for (const target of targets) {
        assert.ok(APPLICATION_STATUSES.includes(target));
      }
    }
  });

  it('never allows a move to the same status', () => {
    for (const status of APPLICATION_STATUSES) {
      assert.equal(canTransition(status, status), false);
    }
  });

  it('treats rejected and withdrawn as final', () => {
    for (const to of APPLICATION_STATUSES) {
      assert.equal(canTransition('rejected', to), false);
      assert.equal(canTransition('withdrawn', to), false);
    }
  });

  it('allows withdrawing from every open status', () => {
    for (const from of ['saved', 'applied', 'technical_test', 'interview', 'offer'] as const) {
      assert.equal(canTransition(from, 'withdrawn'), true);
    }
  });
});

describe('applicationStatusService.changeStatus', () => {
  it('passes the current status as `from` together with the note', async () => {
    const { repository, changes } = createFakeRepository({ userId: '7', status: 'applied' });
    const service = createApplicationStatusService(repository);

    const result = await service.changeStatus('7', '1', {
      status: 'interview',
      note: 'Call on Monday',
    });

    assert.equal(result.status, 'interview');
    assert.deepEqual(changes, [{ from: 'applied', to: 'interview', note: 'Call on Monday' }]);
  });

  it('throws 404 when the application belongs to another user', async () => {
    const { repository, changes } = createFakeRepository({ userId: '7', status: 'applied' });
    const service = createApplicationStatusService(repository);

    await assert.rejects(
      service.changeStatus('8', '1', { status: 'interview' }),
      assertHttpError(404),
    );
    assert.equal(changes.length, 0);
  });

  it('throws 422 with the allowed statuses for an invalid transition', async () => {
    const { repository, changes } = createFakeRepository({ userId: '7', status: 'saved' });
    const service = createApplicationStatusService(repository);

    await assert.rejects(service.changeStatus('7', '1', { status: 'offer' }), (err: unknown) => {
      assertHttpError(422)(err);
      assert.deepEqual((err as HttpError).details, {
        from: 'saved',
        to: 'offer',
        allowed: ['applied', 'withdrawn'],
      });
      return true;
    });
    assert.equal(changes.length, 0);
  });

  it('throws 422 when the new status equals the current one', async () => {
    const { repository } = createFakeRepository({ userId: '7', status: 'interview' });
    const service = createApplicationStatusService(repository);

    await assert.rejects(
      service.changeStatus('7', '1', { status: 'interview' }),
      assertHttpError(422),
    );
  });

  it('throws 409 when the status changes between the read and the update', async () => {
    const { repository, application } = createFakeRepository({ userId: '7', status: 'applied' });
    const service = createApplicationStatusService({
      ...repository,
      async changeStatus(userId, id, change) {
        application.status = 'rejected';
        return repository.changeStatus(userId, id, change);
      },
    });

    await assert.rejects(
      service.changeStatus('7', '1', { status: 'interview' }),
      assertHttpError(409),
    );
  });

  it('throws 404 when the application is deleted between the read and the update', async () => {
    const { repository } = createFakeRepository({ userId: '7', status: 'applied' });
    let deleted = false;
    const service = createApplicationStatusService({
      ...repository,
      async findById(userId, id) {
        return deleted ? null : repository.findById(userId, id);
      },
      async changeStatus() {
        deleted = true;
        return null;
      },
    });

    await assert.rejects(
      service.changeStatus('7', '1', { status: 'interview' }),
      assertHttpError(404),
    );
  });
});

describe('applicationStatusService.listHistory', () => {
  it('returns the events recorded for the owner', async () => {
    const { repository } = createFakeRepository({ userId: '7', status: 'applied' });
    const service = createApplicationStatusService(repository);
    await service.changeStatus('7', '1', { status: 'interview', note: 'Phone screen' });

    const events = await service.listHistory('7', '1');

    assert.deepEqual(
      events.map(({ fromStatus, toStatus, note }) => ({ fromStatus, toStatus, note })),
      [{ fromStatus: 'applied', toStatus: 'interview', note: 'Phone screen' }],
    );
  });

  it('throws 404 for another user instead of returning an empty list', async () => {
    const { repository } = createFakeRepository({ userId: '7', status: 'applied' });
    const service = createApplicationStatusService(repository);

    await assert.rejects(service.listHistory('8', '1'), assertHttpError(404));
  });
});
