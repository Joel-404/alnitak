import type {
  Resume,
  ResumeSummary,
  ResumesRepository,
} from '../repositories/resumes.repository.ts';
import type { CreateResumeInput, UpdateResumeInput } from '../schemas/resumes.schemas.ts';
import { HttpError } from '../utils/http-error.ts';

export const MAX_RESUMES = 20;

export type ResumesService = {
  create(userId: string, input: CreateResumeInput): Promise<Resume>;
  list(userId: string): Promise<ResumeSummary[]>;
  findById(userId: string, id: string): Promise<Resume>;
  update(userId: string, id: string, changes: UpdateResumeInput): Promise<Resume>;
  remove(userId: string, id: string): Promise<void>;
};

// Same 404 for a missing id and for another user's CV, so ids are not revealed.
export const resumeNotFound = () => new HttpError(404, 'Resume not found');

export const createResumesService = (resumes: ResumesRepository): ResumesService => ({
  async create(userId, input) {
    if ((await resumes.list(userId)).length >= MAX_RESUMES) {
      throw new HttpError(409, `You can keep up to ${MAX_RESUMES} CVs`);
    }

    return resumes.create(userId, input);
  },

  async list(userId) {
    return resumes.list(userId);
  },

  async findById(userId, id) {
    const resume = await resumes.findById(userId, id);
    if (!resume) {
      throw resumeNotFound();
    }
    return resume;
  },

  async update(userId, id, changes) {
    const resume = await resumes.update(userId, id, changes);
    if (!resume) {
      throw resumeNotFound();
    }
    return resume;
  },

  async remove(userId, id) {
    if (!(await resumes.delete(userId, id))) {
      throw resumeNotFound();
    }
  },
});
