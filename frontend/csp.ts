// What the page may load and where it may connect. React already escapes every text, so this is
// a second barrier: a script injected by any other way would not run, and could not send the
// token to another site.
export const contentSecurityPolicy = (apiUrl?: string) => {
  const api = apiUrl ? ` ${new URL(apiUrl).origin}` : '';

  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    `connect-src 'self'${api}`,
    "form-action 'self'",
    "base-uri 'none'",
  ].join('; ');
};
