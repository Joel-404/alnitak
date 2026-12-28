import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from '../csp.ts';

describe('content security policy', () => {
  it('only allows the site itself and the API', () => {
    const policy = contentSecurityPolicy('https://api.example.com/some/path');

    expect(policy).toContain("connect-src 'self' https://api.example.com;");
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toContain('unsafe-inline');
    expect(policy).not.toContain('*');
  });

  it('works without an API URL, when both share the origin', () => {
    expect(contentSecurityPolicy()).toContain("connect-src 'self';");
  });
});
