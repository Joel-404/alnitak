import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applicationIdParamSchema,
  changeStatusSchema,
  createApplicationSchema,
  listApplicationsQuerySchema,
  updateApplicationSchema,
} from '../src/schemas/applications.schemas.ts';

describe('applications schemas', () => {
  describe('create', () => {
    it('trims text, defaults the status to saved and strips unknown fields', () => {
      const result = createApplicationSchema.parse({
        company: '  Anthropic ',
        position: 'Software Engineer',
        userId: '999',
      });

      assert.deepEqual(result, {
        company: 'Anthropic',
        position: 'Software Engineer',
        status: 'saved',
      });
    });

    it('requires company and position', () => {
      assert.equal(createApplicationSchema.safeParse({ company: 'Acme' }).success, false);
      assert.equal(
        createApplicationSchema.safeParse({ company: '  ', position: 'Dev' }).success,
        false,
      );
    });

    it('accepts only http and https job URLs', () => {
      const base = { company: 'Acme', position: 'Dev' };

      assert.equal(
        createApplicationSchema.safeParse({ ...base, jobUrl: 'https://jobs.example.com/1' })
          .success,
        true,
      );
      assert.equal(
        createApplicationSchema.safeParse({ ...base, jobUrl: 'javascript:alert(1)' }).success,
        false,
      );
    });

    it('rejects dates that do not exist and unknown statuses', () => {
      const base = { company: 'Acme', position: 'Dev' };

      assert.equal(
        createApplicationSchema.safeParse({ ...base, appliedAt: '2026-02-30' }).success,
        false,
      );
      assert.equal(
        createApplicationSchema.safeParse({ ...base, status: 'ghosted' }).success,
        false,
      );
    });
  });

  describe('update', () => {
    it('accepts a partial body and null to clear an optional field', () => {
      assert.deepEqual(updateApplicationSchema.parse({ position: 'Senior Dev', platform: null }), {
        position: 'Senior Dev',
        platform: null,
      });
    });

    it('rejects an empty body', () => {
      assert.equal(updateApplicationSchema.safeParse({}).success, false);
    });

    it('does not let status be changed through a regular update', () => {
      assert.equal(updateApplicationSchema.safeParse({ status: 'offer' }).success, false);
      assert.deepEqual(updateApplicationSchema.parse({ company: 'Acme', status: 'offer' }), {
        company: 'Acme',
      });
    });

    it('does not allow clearing a required field', () => {
      assert.equal(updateApplicationSchema.safeParse({ company: null }).success, false);
    });
  });

  describe('list query', () => {
    it('applies defaults and converts query strings to numbers', () => {
      assert.deepEqual(listApplicationsQuerySchema.parse({}), { limit: 20, offset: 0 });
      assert.deepEqual(
        listApplicationsQuerySchema.parse({ limit: '5', offset: '10', status: 'applied' }),
        {
          limit: 5,
          offset: 10,
          status: 'applied',
        },
      );
    });

    it('rejects a limit above 100, a negative offset and non numbers', () => {
      assert.equal(listApplicationsQuerySchema.safeParse({ limit: '101' }).success, false);
      assert.equal(listApplicationsQuerySchema.safeParse({ offset: '-1' }).success, false);
      assert.equal(listApplicationsQuerySchema.safeParse({ limit: 'abc' }).success, false);
    });
  });

  describe('change status', () => {
    it('requires a known status and accepts an optional note', () => {
      assert.deepEqual(changeStatusSchema.parse({ status: 'interview', note: ' Call with HR ' }), {
        status: 'interview',
        note: 'Call with HR',
      });
      assert.equal(changeStatusSchema.safeParse({}).success, false);
    });
  });

  describe('id param', () => {
    it('accepts positive integer ids as strings', () => {
      assert.equal(applicationIdParamSchema.safeParse({ id: '42' }).success, true);
    });

    it('rejects anything that is not a safe BIGINT id', () => {
      for (const id of ['0', '-1', 'abc', '1e3', '01', ' 1', '1234567890123456789']) {
        assert.equal(applicationIdParamSchema.safeParse({ id }).success, false, id);
      }
    });
  });
});
