import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TRANSITIONS } from '../../frontend/src/applications/stages.ts';
import { STATUS_TRANSITIONS } from '../src/services/application-status.service.ts';

describe('rules written in both the API and the web client', () => {
  it('allows the same status transitions', () => {
    assert.deepEqual(TRANSITIONS, STATUS_TRANSITIONS);
  });
});
