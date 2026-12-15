import type {
  Application,
  ApplicationsRepository,
} from '../repositories/applications.repository.ts';
import type { CreateApplicationInput } from '../schemas/applications.schemas.ts';

export type ApplicationsService = {
  create(userId: string, input: CreateApplicationInput): Promise<Application>;
};

export const createApplicationsService = (
  applications: Pick<ApplicationsRepository, 'create'>,
): ApplicationsService => ({
  async create(userId, input) {
    return applications.create(userId, input);
  },
});
