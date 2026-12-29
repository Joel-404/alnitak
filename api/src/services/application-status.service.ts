import type {
  Application,
  ApplicationEvent,
  ApplicationsRepository,
} from '../repositories/applications.repository.ts';
import type { ApplicationStatus, ChangeStatusInput } from '../schemas/applications.schemas.ts';
import { HttpError } from '../utils/http-error.ts';

// Allowed moves between statuses. `rejected` and `withdrawn` are final.
// Moving to the current status is not a change, so no status lists itself.
// The web client has a copy (frontend/src/applications/stages.ts); a test keeps them equal.
export const STATUS_TRANSITIONS: Readonly<Record<ApplicationStatus, readonly ApplicationStatus[]>> =
  {
    saved: ['applied', 'withdrawn'],
    applied: ['technical_test', 'interview', 'offer', 'rejected', 'withdrawn'],
    technical_test: ['interview', 'offer', 'rejected', 'withdrawn'],
    interview: ['technical_test', 'offer', 'rejected', 'withdrawn'],
    offer: ['rejected', 'withdrawn'],
    rejected: [],
    withdrawn: [],
  };

export const canTransition = (from: ApplicationStatus, to: ApplicationStatus) =>
  STATUS_TRANSITIONS[from].includes(to);

export type ApplicationStatusService = {
  changeStatus(userId: string, id: string, input: ChangeStatusInput): Promise<Application>;
  listHistory(userId: string, id: string): Promise<ApplicationEvent[]>;
};

type Dependencies = Pick<ApplicationsRepository, 'findById' | 'changeStatus' | 'listEvents'>;

const applicationNotFound = () => new HttpError(404, 'Application not found');

export const createApplicationStatusService = (
  applications: Dependencies,
): ApplicationStatusService => ({
  async changeStatus(userId, id, { status: to, note, appliedAt }) {
    const current = await applications.findById(userId, id);

    if (!current) {
      throw applicationNotFound();
    }

    const from = current.status;

    if (!canTransition(from, to)) {
      throw new HttpError(422, `Cannot change status from ${from} to ${to}`, {
        from,
        to,
        allowed: STATUS_TRANSITIONS[from],
      });
    }

    const updated = await applications.changeStatus(userId, id, {
      from,
      to,
      note,
      // The server only knows the UTC day, so the client's is better when there is one.
      ...(to === 'applied' && { appliedAt: appliedAt ?? new Date().toISOString().slice(0, 10) }),
    });

    if (!updated) {
      // The status changed (or the application was deleted) between the read and the update.
      if (!(await applications.findById(userId, id))) {
        throw applicationNotFound();
      }
      throw new HttpError(409, 'The application status was changed by another request');
    }

    return updated;
  },

  async listHistory(userId, id) {
    if (!(await applications.findById(userId, id))) {
      throw applicationNotFound();
    }

    return applications.listEvents(userId, id);
  },
});
