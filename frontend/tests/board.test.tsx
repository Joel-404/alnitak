import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { localDay } from '../src/ui/local-day.ts';
import { application, workspaceRoutes } from './fixtures.ts';
import { jsonResponse, mockApi, signIn } from './helpers.ts';
import { button, click, renderApp } from './render-app.tsx';

const column = (name: string) => screen.getByRole('region', { name: new RegExp(`^${name},`) });
const card = (company: string) => screen.getByRole('link', { name: company }).closest('li')!;

const chooseMove = (company: string, to: string) =>
  act(async () => {
    fireEvent.change(screen.getByLabelText(`Move ${company} to another stage`), {
      target: { value: to },
    });
  });

// Each event in its own act: the board re-renders between them, as in the browser.
const drag = async (company: string, to: string) => {
  const dataTransfer = { setData: () => {}, effectAllowed: '' };
  await act(async () => fireEvent.dragStart(card(company), { dataTransfer }));
  await act(async () => fireEvent.dragOver(column(to), { dataTransfer }));
  await act(async () => fireEvent.drop(column(to), { dataTransfer }));
};

const openBoard = async (routes = {}, options = {}) => {
  signIn(options);
  const api = mockApi({ ...workspaceRoutes, ...routes });
  await renderApp('/applications');
  return api;
};

describe('application board', () => {
  it('places each application in its stage, with its match and a summary of the search', async () => {
    await openBoard();

    expect(within(column('Applied')).getByText('Orbita Pagos')).toBeInTheDocument();
    expect(within(column('Applied')).getByText('88% match')).toBeInTheDocument();
    expect(within(column('Saved')).getByText('Faro Labs')).toBeInTheDocument();
    expect(within(column('Closed')).getByText('Nimbo Cloud')).toBeInTheDocument();
    expect(
      screen.getByText('2 sent, 1 answered. The first answer usually takes 6 days'),
    ).toBeInTheDocument();
  });

  it('moves an application by dragging it and saves the new status', async () => {
    let sent: unknown;
    await openBoard({
      'POST /applications/1/status': (body: unknown) => {
        sent = body;
        return jsonResponse(200, { application: application('1', 'Orbita Pagos', 'interview') });
      },
    });

    await drag('Orbita Pagos', 'Interview');

    expect(within(column('Interview')).getByText('Orbita Pagos')).toBeInTheDocument();
    expect(sent).toEqual({ status: 'interview' });
    expect(screen.getByText('Orbita Pagos moved to Interview')).toBeInTheDocument();
  });

  it('sends the day of the user when moving to applied', async () => {
    let sent: unknown;
    await openBoard({
      'POST /applications/2/status': (body: unknown) => {
        sent = body;
        return jsonResponse(200, { application: application('2', 'Faro Labs', 'applied') });
      },
    });

    await drag('Faro Labs', 'Applied');

    expect(sent).toEqual({ status: 'applied', appliedAt: localDay(new Date()) });
  });

  it('ignores a drop the API would not allow', async () => {
    const { calls } = await openBoard();

    await drag('Faro Labs', 'Offer');

    expect(within(column('Saved')).getByText('Faro Labs')).toBeInTheDocument();
    expect(calls()).toHaveLength(2);
  });

  it('puts the card back and explains why when the move fails', async () => {
    await openBoard({
      'POST /applications/1/status': () =>
        jsonResponse(500, { error: { message: 'Internal server error' } }),
    });

    await chooseMove('Orbita Pagos', 'interview');

    expect(within(column('Applied')).getByText('Orbita Pagos')).toBeInTheDocument();
    expect(
      screen.getByText('Orbita Pagos was not moved. Internal server error'),
    ).toBeInTheDocument();
  });

  it('loads everything again when another tab changed the status first', async () => {
    const { calls } = await openBoard({
      'POST /applications/1/status': () => jsonResponse(409, { error: { message: 'Changed' } }),
    });

    await chooseMove('Orbita Pagos', 'interview');

    expect(calls().filter((call) => call.startsWith('GET /applications?'))).toHaveLength(2);
  });

  it('asks before closing, and sends the reason', async () => {
    let sent: unknown;
    const { calls } = await openBoard({
      'POST /applications/1/status': (body: unknown) => {
        sent = body;
        return jsonResponse(200, { application: application('1', 'Orbita Pagos', 'rejected') });
      },
    });

    await drag('Orbita Pagos', 'Closed');
    expect(screen.getByRole('dialog', { name: 'Close Orbita Pagos?' })).toBeInTheDocument();
    expect(calls()).toHaveLength(2);

    fireEvent.change(screen.getByLabelText('Note (optional)'), { target: { value: 'No Redis' } });
    await click(button('Close application'));

    expect(sent).toEqual({ status: 'rejected', note: 'No Redis' });
    expect(within(column('Closed')).getByText('Orbita Pagos')).toBeInTheDocument();
  });

  it('does not offer a stage change for a closed application', async () => {
    await openBoard();

    expect(screen.queryByLabelText('Move Nimbo Cloud to another stage')).not.toBeInTheDocument();
  });

  it('lets the demo move cards without calling the API', async () => {
    const { calls } = await openBoard({}, { isDemo: true });

    await chooseMove('Orbita Pagos', 'offer');

    expect(within(column('Offer')).getByText('Orbita Pagos')).toBeInTheDocument();
    expect(calls()).toHaveLength(2);
    expect(screen.getByText(/In the demo it lasts until you reload/)).toBeInTheDocument();
  });

  it('filters by any word and can show everything again', async () => {
    await openBoard();
    const filter = screen.getByRole('searchbox');

    await act(async () => fireEvent.change(filter, { target: { value: 'data faro' } }));
    expect(screen.getByRole('link', { name: 'Faro Labs' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Orbita Pagos' })).not.toBeInTheDocument();

    await act(async () => fireEvent.change(filter, { target: { value: 'nothing like this' } }));
    await click(screen.getByRole('link', { name: 'Show all' }));
    expect(screen.getByRole('link', { name: 'Orbita Pagos' })).toBeInTheDocument();
  });

  it('shows the same applications as stars that link to each one', async () => {
    await openBoard();

    await click(screen.getByRole('link', { name: 'Sky map' }));

    expect(
      screen.getByRole('link', { name: /^Orbita Pagos, .*Applied since .*88% match$/ }),
    ).toHaveAttribute('href', '/applications/1');
  });

  it('invites to start when there is nothing yet', async () => {
    await openBoard({
      'GET /applications': { items: [], total: 0, limit: 100, offset: 0 },
      'GET /applications/journeys': { items: [] },
    });

    expect(screen.getByRole('heading', { name: 'Your sky is empty' })).toBeInTheDocument();
    expect(screen.getByText('Nothing sent yet')).toBeInTheDocument();
  });

  it('asks for every page of a long list', async () => {
    const many = Array.from({ length: 130 }, (_, i) =>
      application(`${i}`, `Company ${i}`, 'saved'),
    );
    signIn();
    let served = 0;
    const { calls } = mockApi({
      ...workspaceRoutes,
      'GET /applications': () => {
        const items = many.slice(served, served + 100);
        served += items.length;
        return jsonResponse(200, { items, total: 130, limit: 100, offset: 0 });
      },
    });

    await renderApp('/applications');

    expect(column('Saved')).toHaveAccessibleName('Saved, 130');
    expect(calls()).toContain('GET /applications?limit=100&offset=100');
  });

  it('offers to try again when loading fails', async () => {
    let broken = true;
    await openBoard({
      'GET /applications': () =>
        broken
          ? jsonResponse(500, { error: { message: 'Internal server error' } })
          : jsonResponse(200, workspaceRoutes['GET /applications']),
    });
    expect(screen.getByRole('alert')).toHaveTextContent('could not be loaded');

    broken = false;
    await click(button('Try again'));

    expect(screen.getByRole('link', { name: 'Orbita Pagos' })).toBeInTheDocument();
  });
});

describe('command palette', () => {
  const results = () => within(screen.getByRole('listbox')).getAllByRole('option');

  it('opens with Ctrl+K, filters, and goes to the chosen one with the keyboard', async () => {
    await openBoard();
    await act(async () => fireEvent.keyDown(window, { key: 'k', ctrlKey: true }));
    const input = screen.getByRole('combobox', { name: 'Go to an application or page' });

    fireEvent.change(input, { target: { value: 'sky' } });
    expect(results()).toHaveLength(1);
    await act(async () => fireEvent.keyDown(input, { key: 'Enter' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Sky map of your applications' })).toBeInTheDocument();
  });

  it('moves the selection with the arrows and wraps around', async () => {
    await openBoard();
    await act(async () => fireEvent.keyDown(window, { key: 'k', metaKey: true }));
    const input = screen.getByRole('combobox', { name: 'Go to an application or page' });

    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(results().at(-1)).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(results()[0]).toHaveAttribute('aria-selected', 'true');
  });
});
