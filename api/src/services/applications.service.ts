import type {
  Application,
  ApplicationPage,
  ApplicationsRepository,
} from '../repositories/applications.repository.ts';
import type {
  CreateApplicationInput,
  ListApplicationsQuery,
} from '../schemas/applications.schemas.ts';

export type ApplicationsService = {
  create(userId: string, input: CreateApplicationInput): Promise<Application>;
  list(userId: string, query: ListApplicationsQuery): Promise<ApplicationPage>;
};

export const createApplicationsService = (
  applications: Pick<ApplicationsRepository, 'create' | 'list'>,
): ApplicationsService => ({
  async create(userId, input) {
    return applications.create(userId, input);
  },

  async list(userId, query) {
    return applications.list(userId, query);
  },
});
