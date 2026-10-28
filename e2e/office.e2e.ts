import { expect, test } from './fixtures.ts';

// One database for the run (playwright.config.ts): the tests build on each other, in this order.
test.describe.configure({ mode: 'serial' });

test('saves the sender', async ({ page }) => {
	await page.goto('/settings');
	await page.locator('input[name=name]').fill('Example Dev LLC');
	await page.locator('input[name=taxId]').fill('00-0000000');
	await page.locator('textarea[name=address]').fill('1 Example Street\nExample City');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
});

test('adds a client', async ({ page }) => {
	await page.goto('/clients/new');
	await page.locator('input[name=name]').fill('Acme Testing GmbH');
	await page.locator('textarea[name=address]').fill('Teststraße 1\n00000 Musterstadt');
	await page.locator('input[name=hourlyRate]').fill('100');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page).toHaveURL(/\/clients$/);
	await expect(page.getByRole('link', { name: 'Acme Testing GmbH' })).toBeVisible();
});

test('previews a draft invoice as PDF', async ({ page }) => {
	await page.goto('/invoices');
	// The preview is a frame of the app's own PDF, with Svelte's inline onload (D19)
	const pdf = page.waitForResponse((r) => /\/invoices\/\d+\/pdf/.test(r.url()) && r.ok());
	await page.getByRole('button', { name: 'Neue Rechnung' }).click();
	await expect(page).toHaveURL(/\/invoices\/\d+$/);
	expect((await pdf).headers()['content-type']).toBe('application/pdf');
	await expect(page.locator('iframe[title=PDF-Vorschau]')).toBeVisible();
});

test('opens every page', async ({ page }) => {
	for (const path of ['/', '/time', '/time/stats', '/clients', '/invoices', '/accounting']) {
		const response = await page.goto(path);
		expect(response?.ok(), path).toBe(true);
		await page.waitForLoadState('networkidle');
	}
});
