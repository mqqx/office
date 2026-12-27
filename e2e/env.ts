/** What the e2e server (serve.ts) and the tests agree on. */
export const PORT = 4183;
export const APP_PORT = 4184;
export const JWKS_PORT = 4185;
export const AUDIENCE = 'office-e2e';
export const USER = 'tom@example.com';
/** Written by serve.ts on every start; gitignored. Not test-results/: Playwright empties that */
export const TOKEN_FILE = new URL('.access-token', import.meta.url).pathname;
/** The token wealth would send for /api/receivables (D33); a dummy for the run */
export const RECEIVABLES_TOKEN = 'e2e-receivables-token';
/** The token me would send for /api/dashboard (D38) */
export const ME_TOKEN = 'e2e-me-token';
