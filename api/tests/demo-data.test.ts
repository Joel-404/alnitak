import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { matchAnalysisSchema } from '../src/ai/prompts/match-analysis.ts';
import { demoData } from '../src/demo/demo-data.ts';
import { createApplicationSchema } from '../src/schemas/applications.schemas.ts';
import { loginSchema, registerSchema } from '../src/schemas/auth.schemas.ts';
import { createResumeSchema } from '../src/schemas/resumes.schemas.ts';
import { canTransition } from '../src/services/application-status.service.ts';

// The seed writes straight to the database, so it must follow the rules the API enforces.
describe('demo data', () => {
  it('passes the same validation as data sent to the API', () => {
    assert.ok(createResumeSchema.safeParse(demoData.resume).success);

    for (const { company, position, jobDescription, platform, workMode } of demoData.applications) {
      const input = { company, position, jobDescription, platform, workMode };
      assert.ok(createApplicationSchema.safeParse(input).success, company);
    }
  });

  it('has histories the state machine allows, in chronological order', () => {
    for (const { company, events } of demoData.applications) {
      assert.equal(events[0].to, 'saved', company);
      for (let i = 1; i < events.length; i++) {
        assert.ok(canTransition(events[i - 1].to, events[i].to), `${company}: ${events[i].to}`);
        assert.ok(events[i].daysAgo < events[i - 1].daysAgo, company);
      }
    }
  });

  it('has analyses that fit the schema and only cite evidence that is in the CV', () => {
    for (const { company, analysis } of demoData.applications) {
      if (!analysis) continue;
      assert.ok(matchAnalysisSchema.safeParse(analysis).success, company);
      for (const { evidence } of analysis.strengths) {
        assert.ok(demoData.resume.content.includes(evidence), `${company}: ${evidence}`);
      }
    }
  });

  it('uses an address nobody can register or log in with', () => {
    const { email } = demoData.user;

    assert.equal(
      registerSchema.safeParse({ email, password: 'x'.repeat(12), name: 'A' }).success,
      false,
    );
    assert.equal(loginSchema.safeParse({ email, password: 'x' }).success, false);
  });
});
