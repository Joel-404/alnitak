import { z } from 'zod';

export const APPLICATION_STATUSES = [
  'saved',
  'applied',
  'technical_test',
  'interview',
  'offer',
  'rejected',
  'withdrawn',
] as const;

export const WORK_MODES = ['remote', 'hybrid', 'onsite'] as const;

const status = z.enum(APPLICATION_STATUSES);

const requiredText = (max: number) => z.string().trim().min(1).max(max);

const optionalFields = {
  jobUrl: z.httpUrl().max(2048),
  jobDescription: z.string().trim().min(1).max(20000),
  platform: requiredText(100),
  workMode: z.enum(WORK_MODES),
  // Year 0000 is a valid ISO date that PostgreSQL rejects. ISO dates compare well as text.
  appliedAt: z.iso
    .date()
    .refine((date) => date >= '1970-01-01' && date <= '2100-12-31', 'Date out of range'),
};

export const createApplicationSchema = z.object({
  company: requiredText(200),
  position: requiredText(200),
  jobUrl: optionalFields.jobUrl.optional(),
  jobDescription: optionalFields.jobDescription.optional(),
  platform: optionalFields.platform.optional(),
  workMode: optionalFields.workMode.optional(),
  appliedAt: optionalFields.appliedAt.optional(),
  status: status.default('saved'),
});

// Status is left out on purpose: it changes only through POST /applications/:id/status,
// so every change is recorded in application_events. Unknown keys are stripped,
// which turns a body like { "status": "offer" } into {} and fails the refine below.
export const updateApplicationSchema = z
  .object({
    company: requiredText(200).optional(),
    position: requiredText(200).optional(),
    jobUrl: optionalFields.jobUrl.nullable().optional(),
    jobDescription: optionalFields.jobDescription.nullable().optional(),
    platform: optionalFields.platform.nullable().optional(),
    workMode: optionalFields.workMode.nullable().optional(),
    appliedAt: optionalFields.appliedAt.nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one editable field is required',
  });

export const listApplicationsQuerySchema = z.object({
  status: status.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
});

export const changeStatusSchema = z.object({
  // The day it was sent, in the user's time zone. Only used when moving to `applied`.
  appliedAt: optionalFields.appliedAt.optional(),
  status,
  note: z.string().trim().min(1).max(1000).optional(),
});

// BIGINT ids travel as strings. Up to 18 digits always fits in a BIGINT,
// so a huge id is rejected here instead of reaching PostgreSQL as an out-of-range error.
export const applicationIdParamSchema = z.object({
  id: z.string().regex(/^[1-9][0-9]{0,17}$/, 'Invalid application id'),
});

export type ApplicationStatus = z.infer<typeof status>;
export type WorkMode = (typeof WORK_MODES)[number];
export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
export type ListApplicationsQuery = z.infer<typeof listApplicationsQuerySchema>;
export type ChangeStatusInput = z.infer<typeof changeStatusSchema>;
