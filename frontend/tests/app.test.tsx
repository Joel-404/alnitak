import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app.tsx';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe('App routes', () => {
  it('shows the home page at /', () => {
    renderAt('/');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Know where every job application stands' }),
    ).toBeInTheDocument();
  });

  it('shows the not found page for an unknown address, with a way back home', () => {
    renderAt('/does-not-exist');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Go to the home page' }));

    expect(
      screen.getByRole('heading', { name: 'Know where every job application stands' }),
    ).toBeInTheDocument();
  });
});
