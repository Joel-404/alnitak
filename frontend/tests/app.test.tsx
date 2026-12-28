import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { click, renderApp } from './render-app.tsx';

describe('App routes', () => {
  it('shows the home page at /, with a sample sky map', async () => {
    await renderApp('/');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Chart your way to an offer' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /^Orbita Pagos, Backend Developer: Interview since/ }),
    ).toBeInTheDocument();
  });

  it('shows the not found page for an unknown address, with a way back home', async () => {
    await renderApp('/does-not-exist');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();

    await click(screen.getByRole('link', { name: 'Go to the home page' }));

    expect(screen.getByRole('heading', { name: 'Chart your way to an offer' })).toBeInTheDocument();
  });
});
