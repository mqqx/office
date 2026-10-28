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

test('orders the day by time and marks overlaps', async ({ page }) => {
	// A second client, for an overlap across clients
	await page.goto('/clients/new');
	await page.locator('input[name=name]').fill('Globex Testing GmbH');
	await page.locator('textarea[name=address]').fill('Testweg 2\n00000 Musterstadt');
	await page.getByRole('button', { name: 'Speichern' }).click();
	await expect(page).toHaveURL(/\/clients$/);

	await page.goto('/time?day=2026-01-05');
	const rows = page.locator('form.editor .row:not(.labels):not(.billed)');
	const time = (i: number) => rows.nth(i).getByLabel('Zeit');
	const activity = (i: number) => rows.nth(i).getByLabel('Tätigkeit');
	const marked = (name: string) => new RegExp(`(^|\\s)${name}(\\s|$)`);

	await time(0).fill('8:15-10:15');
	await activity(0).fill('Später');
	await time(1).fill('7:45-8:15');
	await activity(1).fill('Früher');
	// Leaving the row puts it in its place; focus stays where it went
	await time(2).click();
	await expect(activity(0)).toHaveValue('Früher');
	await expect(activity(1)).toHaveValue('Später');
	await expect(time(2)).toBeFocused();

	// Same client: marked, as the save refuses it (D10)
	await time(2).fill('9-9:30');
	await activity(2).fill('Dazwischen');
	await expect(time(1)).toHaveClass(marked('clash'));
	await expect(time(2)).toHaveClass(marked('clash'));
	await expect(time(2)).toHaveAttribute('title', 'Überschneidet sich mit 08:15–10:15');
	await expect(time(0)).not.toHaveClass(marked('clash'));
	await expect(page.getByText('Zeiten desselben Kunden überschneiden sich.')).toBeVisible();

	// Another client: times may overlap, nothing marked, and the day saves (D20)
	await rows.nth(2).getByLabel('Kunde').selectOption({ label: 'Globex Testing GmbH' });
	await expect(time(1)).not.toHaveClass(marked('clash'));
	await expect(time(2)).not.toHaveClass(marked('clash'));
	await expect(page.getByText('Zeiten desselben Kunden überschneiden sich.')).toHaveCount(0);
	await page.getByRole('button', { name: 'Tag speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await page.reload();
	await expect(activity(0)).toHaveValue('Früher');
	await expect(activity(2)).toHaveValue('Dazwischen');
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
