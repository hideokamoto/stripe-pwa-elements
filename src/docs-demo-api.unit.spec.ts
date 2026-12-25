import { isAllowedRequest, type ApiEnv } from '../docs/src/lib/api-helpers';

/** The docs site has no test setup of its own, so the access check of its demo API is tested here. */
describe('docs demo API: isAllowedRequest', () => {
  const site = 'https://docs.example.com';
  const env = { ALLOWED_ORIGINS: 'https://partner.example.com' } as ApiEnv;
  const isAllowed = (headers: Record<string, string>) => isAllowedRequest(new Request(`${site}/api/config`, { headers }), env);

  it.each<[string, Record<string, string>]>([
    ['a same-origin GET, which has no Origin header', { 'Sec-Fetch-Site': 'same-origin' }],
    ['the site itself, even when ALLOWED_ORIGINS does not list it', { Origin: site }],
    ['an origin in ALLOWED_ORIGINS', { Origin: 'https://partner.example.com' }],
  ])('allows %s', (_, headers) => {
    expect(isAllowed(headers)).toBe(true);
  });

  it.each<[string, Record<string, string>]>([
    ['another origin', { Origin: 'https://evil.example' }],
    ['another origin that claims to be same-origin', { 'Origin': 'https://evil.example', 'Sec-Fetch-Site': 'same-origin' }],
    ['an opaque origin', { Origin: 'null' }],
    ['a cross-site request without an Origin header', { 'Sec-Fetch-Site': 'cross-site' }],
    ['a sibling subdomain without an Origin header', { 'Sec-Fetch-Site': 'same-site' }],
    ['a request without either header', {}],
  ])('rejects %s', (_, headers) => {
    expect(isAllowed(headers)).toBe(false);
  });
});
