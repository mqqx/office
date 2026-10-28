import { test as base, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PORT, TOKEN_FILE } from './env.ts';

/**
 * `page` is signed in through the stand-in for Cloudflare Access, and a test fails when the
 * Content-Security-Policy blocked anything on any of its pages, so a dependency that starts
 * loading a script or a host from elsewhere shows up here.
 */
export const test = base.extend({
	context: async ({ context }, use) => {
		await context.addCookies([
			{
				name: 'CF_Authorization',
				value: readFileSync(TOKEN_FILE, 'utf8'),
				url: `http://localhost:${PORT}`
			}
		]);
		const violations: string[] = [];
		context.on('console', (message) => {
			if (message.text().includes('Content Security Policy')) violations.push(message.text());
		});
		await use(context);
		expect(violations).toEqual([]);
	}
});

export { expect };
