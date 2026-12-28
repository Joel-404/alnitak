import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { application, resume, workspaceRoutes } from './fixtures.ts';
import { jsonResponse, mockApi, signIn } from './helpers.ts';
import { button, click, fill, renderApp } from './render-app.tsx';

const open = async (path: string, routes = {}, options = {}) => {
  signIn(options);
  const api = mockApi({
    ...workspaceRoutes,
    'GET /applications/1/matches': { items: [] },
    'GET /resumes': { items: [resume] },
    ...routes,
  });
  await renderApp(path);
  return api;
};

describe('application form', () => {
  it('creates an application and shows it on the board', async () => {
    let sent: unknown;
    await open('/applications', {
      'POST /applications': (body: unknown) => {
        sent = body;
        return jsonResponse(201, { application: application('9', 'Cauce Energía', 'applied') });
      },
    });
    await click(button('New application'));
    fill('Company', '  Cauce Energía ');
    fill('Position', 'API Developer');
    fill('Stage', 'applied');

    await click(button('Save application'));

    // Empty fields are left out: the API does not accept null when creating.
    expect(sent).toEqual({
      company: 'Cauce Energía',
      position: 'API Developer',
      status: 'applied',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const column = screen.getByRole('region', { name: 'Applied, 2' });
    expect(within(column).getByText('Cauce Energía')).toBeInTheDocument();
  });

  it('keeps the form open with the API error next to its field', async () => {
    await open('/applications', {
      'POST /applications': () =>
        jsonResponse(400, {
          error: { message: 'Invalid request body', details: { jobUrl: ['Invalid URL'] } },
        }),
    });
    await click(button('New application'));
    fill('Company', 'Cauce');
    fill('Position', 'API Developer');
    fill('Link to the offer', 'https://x');

    await click(button('Save application'));

    expect(screen.getByLabelText('Link to the offer')).toHaveAccessibleDescription('Invalid URL');
    expect(screen.getByLabelText('Company')).toHaveValue('Cauce');
  });

  it('edits an application and sends null for what was cleared', async () => {
    let sent: Record<string, unknown> = {};
    await open('/applications/1', {
      'PATCH /applications/1': (body: Record<string, unknown>) => {
        sent = body;
        return jsonResponse(200, { application: application('1', 'Orbita', 'applied') });
      },
    });
    await click(button('Edit'));
    expect(screen.getByLabelText('Found on')).toHaveValue('LinkedIn');
    fill('Company', 'Orbita');
    fill('Found on', '');

    await click(button('Save changes'));

    expect(sent).toMatchObject({ company: 'Orbita', platform: null, workMode: 'remote' });
    expect(sent).not.toHaveProperty('status');
    expect(screen.getByRole('heading', { level: 1, name: 'Orbita' })).toBeInTheDocument();
  });

  it('says how much a pasted description exceeds the limit, and does not send it', async () => {
    const { calls } = await open('/applications');
    await click(button('New application'));
    fill('Company', 'Cauce');
    fill('Position', 'API Developer');
    fill('Job description', 'x'.repeat(20_005));

    expect(screen.getByLabelText('Job description')).toHaveAccessibleDescription(
      '5 characters over the limit',
    );
    expect(screen.getByLabelText('Job description')).toBeInvalid();
    await click(button('Save application'));
    expect(calls()).toHaveLength(2);
  });

  it('deletes only after confirming, and goes back to the board', async () => {
    const { calls } = await open('/applications/1', {
      'DELETE /applications/1': () => new Response(null, { status: 204 }),
    });
    await click(button('Delete'));
    expect(calls()).not.toContain('DELETE /applications/1');

    await click(button('Delete application'));

    expect(calls()).toContain('DELETE /applications/1');
    expect(screen.getByRole('heading', { name: 'Applications' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Orbita Pagos' })).not.toBeInTheDocument();
  });
});

describe('CVs', () => {
  it('adds a CV and refreshes the list', async () => {
    const items = [resume];
    let sent: unknown;
    await open('/resumes', {
      'GET /resumes': () => jsonResponse(200, { items }),
      'POST /resumes': (body: unknown) => {
        sent = body;
        items.unshift({ ...resume, id: '8', title: 'Data CV' });
        return jsonResponse(201, { resume: {} });
      },
    });
    await click(button('Add CV'));
    fill('Name', 'Data CV');
    fill('Text of the CV', 'SQL and Python');
    expect(screen.getByText('14 of 30,000')).toBeInTheDocument();

    await click(button('Save CV'));

    expect(sent).toEqual({ title: 'Data CV', content: 'SQL and Python' });
    expect(screen.getByRole('button', { name: 'Edit Data CV' })).toBeInTheDocument();
  });

  it('loads the text when editing', async () => {
    await open('/resumes', {
      'GET /resumes/7': { resume: { ...resume, content: 'Node.js and Express' } },
    });

    await click(button('Edit Backend CV'));

    expect(screen.getByLabelText('Text of the CV')).toHaveValue('Node.js and Express');
  });

  it('keeps the confirmation open when deleting fails', async () => {
    await open('/resumes', {
      'DELETE /resumes/7': () => jsonResponse(500, { error: { message: 'Internal server error' } }),
    });
    await click(button('Delete Backend CV'));

    await click(button('Delete CV'));

    const dialog = screen.getByRole('dialog', { name: 'Delete Backend CV?' });
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Internal server error');
  });
});

describe('demo', () => {
  it('disables every change that would need the API, and offers an account', async () => {
    await open('/applications/1', {}, { isDemo: true });
    expect(button('Edit')).toBeDisabled();
    expect(button('Delete')).toBeDisabled();

    await click(screen.getByRole('link', { name: 'CVs' }));
    expect(button('Add CV')).toBeDisabled();
    expect(button('Delete Backend CV')).toBeDisabled();

    await click(screen.getByRole('link', { name: 'Create an account' }));
    expect(screen.getByRole('heading', { name: 'Create an account' })).toBeInTheDocument();
  });

  it('opens a CV only to read it', async () => {
    await open(
      '/resumes',
      { 'GET /resumes/7': { resume: { ...resume, content: 'Node.js' } } },
      { isDemo: true },
    );

    await click(button('Read Backend CV'));

    expect(screen.getByLabelText('Text of the CV')).toHaveAttribute('readonly');
    expect(screen.queryByRole('button', { name: 'Save CV' })).not.toBeInTheDocument();
    await act(async () => fireEvent.click(button('Close')));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
