import './setup.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.ts';
import { RESUME_MAX_LENGTH } from '../src/schemas/resumes.schemas.ts';
import { registerAndLogin } from './helpers.ts';

const cvText = 'Joel Mina\nBackend developer: Node.js, TypeScript, PostgreSQL.';

const create = (token: string, body: object) =>
  request(app).post('/resumes').set('Authorization', `Bearer ${token}`).send(body);

const createResume = async (token: string, title = 'Backend CV') => {
  const res = await create(token, { title, content: cvText });
  assert.equal(res.status, 201);
  return res.body.resume;
};

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('resumes', () => {
  describe('POST /resumes', () => {
    it('stores a CV and returns it with its text', async () => {
      const { token } = await registerAndLogin();

      const res = await create(token, { title: '  Backend CV ', content: cvText });

      assert.equal(res.status, 201);
      assert.match(res.body.resume.id, /^\d+$/);
      assert.equal(res.body.resume.title, 'Backend CV');
      assert.equal(res.body.resume.content, cvText);
    });

    it('rejects an empty CV and one longer than the limit', async () => {
      const { token } = await registerAndLogin();

      const empty = await create(token, { title: 'CV', content: '   ' });
      const tooLong = await create(token, {
        title: 'CV',
        content: 'a'.repeat(RESUME_MAX_LENGTH + 1),
      });

      assert.equal(empty.status, 400);
      assert.equal(tooLong.status, 400);
      assert.ok(tooLong.body.error.details.content);
    });

    it('returns 401 without a token', async () => {
      const res = await request(app).post('/resumes').send({ title: 'CV', content: cvText });

      assert.equal(res.status, 401);
    });
  });

  describe('GET /resumes', () => {
    it('lists only the user CVs, newest first, without the full text', async () => {
      const { token } = await registerAndLogin();
      const other = await registerAndLogin();
      await createResume(other.token, 'Not mine');
      const first = await createResume(token, 'First');
      const second = await createResume(token, 'Second');

      const res = await request(app).get('/resumes').set(auth(token));

      assert.equal(res.status, 200);
      assert.deepEqual(
        res.body.items.map((r: { id: string }) => r.id),
        [second.id, first.id],
      );
      assert.equal(res.body.items[0].content, undefined);
      assert.equal(res.body.items[0].contentLength, cvText.length);
    });
  });

  describe('GET /resumes/:id', () => {
    it('returns the CV to its owner and the same 404 to anyone else', async () => {
      const owner = await registerAndLogin();
      const stranger = await registerAndLogin();
      const resume = await createResume(owner.token);

      const mine = await request(app).get(`/resumes/${resume.id}`).set(auth(owner.token));
      const foreign = await request(app).get(`/resumes/${resume.id}`).set(auth(stranger.token));
      const missing = await request(app).get('/resumes/999999999999').set(auth(owner.token));

      assert.equal(mine.status, 200);
      assert.equal(mine.body.resume.content, cvText);
      assert.equal(foreign.status, 404);
      assert.equal(missing.status, 404);
      assert.equal(foreign.body.error.message, missing.body.error.message);
    });

    it('returns 400 for a malformed id', async () => {
      const { token } = await registerAndLogin();

      const res = await request(app).get('/resumes/abc').set(auth(token));

      assert.equal(res.status, 400);
    });
  });

  describe('PATCH /resumes/:id', () => {
    it('updates only the fields sent and refreshes updatedAt', async () => {
      const { token } = await registerAndLogin();
      const resume = await createResume(token);

      const res = await request(app)
        .patch(`/resumes/${resume.id}`)
        .set(auth(token))
        .send({ title: 'Senior backend CV' });

      assert.equal(res.status, 200);
      assert.equal(res.body.resume.title, 'Senior backend CV');
      assert.equal(res.body.resume.content, cvText);
      assert.ok(new Date(res.body.resume.updatedAt) > new Date(resume.updatedAt));
    });

    it('returns 400 for an empty body and 404 for another user CV, leaving it unchanged', async () => {
      const owner = await registerAndLogin();
      const stranger = await registerAndLogin();
      const resume = await createResume(owner.token);

      const empty = await request(app)
        .patch(`/resumes/${resume.id}`)
        .set(auth(owner.token))
        .send({});
      const foreign = await request(app)
        .patch(`/resumes/${resume.id}`)
        .set(auth(stranger.token))
        .send({ content: 'Hijacked' });
      const check = await request(app).get(`/resumes/${resume.id}`).set(auth(owner.token));

      assert.equal(empty.status, 400);
      assert.equal(foreign.status, 404);
      assert.equal(check.body.resume.content, cvText);
    });
  });

  describe('DELETE /resumes/:id', () => {
    it('deletes the CV, and another user cannot delete it', async () => {
      const owner = await registerAndLogin();
      const stranger = await registerAndLogin();
      const resume = await createResume(owner.token);

      const foreign = await request(app).delete(`/resumes/${resume.id}`).set(auth(stranger.token));
      const mine = await request(app).delete(`/resumes/${resume.id}`).set(auth(owner.token));
      const again = await request(app).delete(`/resumes/${resume.id}`).set(auth(owner.token));

      assert.equal(foreign.status, 404);
      assert.equal(mine.status, 204);
      assert.equal(again.status, 404);
    });
  });
});
