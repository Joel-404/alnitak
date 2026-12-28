export const AFTER_LOGIN = '/applications';

// The address comes from the router state, which only this app writes. Checked anyway:
// "//other.site" is a valid path for the browser and would leave the app.
export const returnPath = (state: unknown): string => {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && /^\/(?!\/)/.test(from) ? from : AFTER_LOGIN;
};
