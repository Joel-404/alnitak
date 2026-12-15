import type {
  Application,
  ApplicationPage,
  ApplicationsRepository,
} from '../repositories/applications.repository.ts';
import type {
  CreateApplicationInput,
  ListApplicationsQuery,
} from '../schemas/applications.schemas.ts';
import { HttpError } from '../utils/http-error.ts';

export type ApplicationsService = {
  create(userId: string, input: CreateApplicationInput): Promise<Application>;
  list(userId: string, query: ListApplicationsQuery): Promise<ApplicationPage>;
  findById(userId: string, id: string): Promise<Application>;
};

// Same response for an id that does not exist and for one that belongs to another user,
// so the API never reveals which ids exist.
const applicationNotFound = () => new HttpError(404, 'Application not found');

export const createApplicationsService = (
  applications: Pick<ApplicationsRepository, 'create' | 'list' | 'findById'>,
): ApplicationsService => ({
  async create(userId, input) {
    return applications.create(userId, input);
  },

  async list(userId, query) {
    return applications.list(userId, query);
  },

  async findById(userId, id) {
    const application = await applications.findById(userId, id);

    if (!application) {
      throw applicationNotFound();
    }

    return application;
  },
});
