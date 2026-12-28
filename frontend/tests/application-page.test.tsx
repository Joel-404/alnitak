import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { analysis, application, resume, workspaceRoutes } from './fixtures.ts';
import { jsonResponse, mockApi, signIn } from './helpers.ts';
import { button, click, renderApp } from './render-app.tsx';

const described = application('1', 'Orbita Pagos', 'applied', {
  jobDescription: 'Node.js and PostgreSQL',
  jobUrl: 'https://example.com/jobs/1',
  appliedAt: '2026-12-08',
});

const open = async (routes = {}, item = described) => {
  signIn();
  const api = mockApi({
    ...workspaceRoutes,
    'GET /applications': { items: [item], total: 1, limit: 100, offset: 0 },
    'GET /applications/1/matches': { items: [] },
    'GET /resumes': { items: [resume] },
    ...routes,
  });
  await renderApp('/applications/1');
  return api;
};

describe('application page', () => {
  it('shows the data, the history with its notes, and the link to the offer', async () => {
    await open();

    expect(screen.getByRole('heading', { level: 1, name: 'Orbita Pagos' })).toBeInTheDocument();
    const history = screen.getByRole('region', { name: 'History' });
    expect(within(history).getAllByRole('listitem')).toHaveLength(2);
    expect(within(history).getByText('Sent the backend CV')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the original' })).toHaveAttribute(
      'href',
      'https://example.com/jobs/1',
    );
    // A date without time: the time zone must not move it to the day before.
    expect(screen.getByText('Dec 8, 2026')).toBeInTheDocument();
  });

  it('adds a stage change to the history', async () => {
    await open({
      'POST /applications/1/status': () =>
        jsonResponse(200, { application: { ...described, status: 'interview' } }),
    });

    await act(async () =>
      fireEvent.change(screen.getByLabelText('Move Orbita Pagos to another stage'), {
        target: { value: 'interview' },
      }),
    );

    const items = within(screen.getByRole('region', { name: 'History' })).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[2]).toHaveTextContent('Interview');
  });

  it('shows the newest analysis with evidence, and required gaps before optional ones', async () => {
    await open({
      'GET /applications/1/matches': { items: [analysis('b', 74), analysis('a', 50)] },
    });

    expect(screen.getByText('Partial match, 74 of 100')).toBeInTheDocument();
    expect(screen.getByText('Built REST APIs with Express')).toBeInTheDocument();
    const required = screen.getByText('Required');
    expect(
      required.compareDocumentPosition(screen.getByText('Optional')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByText(/sample written by hand/)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Other analyses of this offer'), {
      target: { value: 'a' },
    });
    expect(screen.getByText('Summary of analysis a')).toBeInTheDocument();
  });

  it('says when an analysis is a handwritten sample', async () => {
    await open({
      'GET /applications/1/matches': {
        items: [analysis('a', 88, { model: 'handwritten-sample' })],
      },
    });

    expect(screen.getByText(/sample written by hand for the demo/)).toBeInTheDocument();
  });

  it('compares the chosen CV and updates the score everywhere', async () => {
    let sent: unknown;
    await open({
      'POST /applications/1/match': (body: unknown) => {
        sent = body;
        return jsonResponse(201, { analysis: analysis('new', 91), cached: false });
      },
    });

    await click(button('Compare with this offer'));

    expect(sent).toEqual({ resumeId: '7' });
    expect(screen.getByText('Partial match, 91 of 100')).toBeInTheDocument();
    await click(screen.getByRole('link', { name: 'All applications' }));
    expect(screen.getByText('91% match')).toBeInTheDocument();
  });

  it.each([
    [503, 'AI features are not configured'],
    [429, 'Daily AI analysis limit reached, try again tomorrow'],
  ])('explains a %i and keeps the previous analysis', async (status, message) => {
    await open({
      'GET /applications/1/matches': { items: [analysis('a', 50)] },
      'POST /applications/1/match': () => jsonResponse(status, { error: { message } }),
    });

    await click(button('Compare again'));

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(screen.getByText('Summary of analysis a')).toBeInTheDocument();
  });

  it('says what is needed before comparing', async () => {
    await open({}, { ...described, jobDescription: null });

    expect(screen.getByText(/Add the job description to this application/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Compare/ })).not.toBeInTheDocument();
  });

  it('shows a way back for an application that does not exist', async () => {
    signIn();
    mockApi(workspaceRoutes);
    await renderApp('/applications/999');

    expect(screen.getByRole('heading', { name: 'Application not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all applications' })).toBeInTheDocument();
  });
});
