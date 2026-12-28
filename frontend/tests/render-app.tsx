import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { App } from '../src/app.tsx';
import { SessionProvider } from '../src/session/session.tsx';

// Waits for the requests that start on the first render.
export const renderApp = async (path: string) => {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <SessionProvider>
          <App />
        </SessionProvider>
      </MemoryRouter>,
    );
  });
};

export const click = async (element: HTMLElement) => {
  await act(async () => {
    fireEvent.click(element);
  });
};

export const button = (name: string | RegExp) => screen.getByRole('button', { name });

export const fill = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
