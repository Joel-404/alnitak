import { z } from 'zod';

// A CV is sent to the model as part of a prompt, so its size is also a cost limit.
export const RESUME_MAX_LENGTH = 30_000;

const title = z.string().trim().min(1).max(120);
const content = z.string().trim().min(1).max(RESUME_MAX_LENGTH);

export const createResumeSchema = z.object({ title, content });

export const updateResumeSchema = z
  .object({ title: title.optional(), content: content.optional() })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field is required',
  });

export const resumeIdParamSchema = z.object({
  id: z.string().regex(/^[1-9][0-9]{0,17}$/, 'Invalid resume id'),
});

export type CreateResumeInput = z.infer<typeof createResumeSchema>;
export type UpdateResumeInput = z.infer<typeof updateResumeSchema>;
