import { RECEIVABLES_TOKEN } from './env.ts';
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
	// Leaving a time field puts its row in place, and focus follows the row
	await time(1).fill('7:45-8:15');
	await page.keyboard.press('Tab');
	await expect(activity(0)).toBeFocused();
	await page.keyboard.type('Früher');
	await expect(activity(1)).toHaveValue('Später');

	// Same client: marked, as the save refuses it (D10)
	await time(2).fill('9-9:30');
	await activity(2).fill('Dazwischen');
	await expect(time(1)).toHaveClass(marked('clash'));
	await expect(time(2)).toHaveClass(marked('clash'));
	await expect(time(2)).toHaveAttribute('title', 'Überschneidet sich mit 08:15–10:15');
	await expect(time(0)).not.toHaveClass(marked('clash'));
	await expect(page.getByText('Zeiten desselben Kunden überschneiden sich.')).toBeVisible();

	// Another client: times may overlap, nothing marked or offered, and the day saves (D20)
	await rows.nth(2).getByLabel('Kunde').selectOption({ label: 'Globex Testing GmbH' });
	await expect(time(1)).not.toHaveClass(marked('clash'));
	await expect(time(2)).not.toHaveClass(marked('clash'));
	await expect(page.getByRole('button', { name: 'Vorrang' })).toHaveCount(0);
	await expect(page.getByText('Zeiten desselben Kunden überschneiden sich.')).toHaveCount(0);
	await page.getByRole('button', { name: 'Tag speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
	await page.reload();
	await expect(activity(0)).toHaveValue('Früher');
	await expect(activity(2)).toHaveValue('Dazwischen');
});

test('orders pasted rows by time right away', async ({ page }) => {
	await page.goto('/time?day=2026-01-07');
	const rows = page.locator('form.editor .row:not(.labels):not(.billed)');
	const times = () =>
		rows.getByLabel('Zeit').evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value));

	await rows.nth(0).getByLabel('Zeit').fill('13:00-14:00');
	await rows.nth(0).getByLabel('Tätigkeit').fill('Mittag');
	// Rows copied from a spreadsheet, out of order: von, bis, Tätigkeit
	await rows
		.nth(1)
		.getByLabel('Tätigkeit')
		.evaluate((input) => {
			const data = new DataTransfer();
			data.setData('text/plain', '15:00\t16:00\tNachmittag\n09:00\t11:00\tMorgen');
			input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
		});
	await expect.poll(times).toEqual(['09:00–11:00', '13:00-14:00', '15:00–16:00', '']);

	// Gaps between the times show as breaks, as in the month list
	await expect(page.locator('form.editor .break')).toHaveText(['Pause · 2h', 'Pause · 1h']);

	// The pasted rows stand out until edited
	const pasted = /(^|\s)pasted(\s|$)/;
	await expect(rows.nth(0)).toHaveClass(pasted);
	await expect(rows.nth(1)).not.toHaveClass(pasted);
	await expect(rows.nth(2)).toHaveClass(pasted);
	await expect(page.getByText('2 Zeilen eingefügt')).toBeVisible();
	await rows.nth(2).getByLabel('Tätigkeit').fill('Später Nachmittag');
	await expect(rows.nth(2)).not.toHaveClass(pasted);
	await expect(rows.nth(0)).toHaveClass(pasted);
});

test('lets a time take priority, splitting what it overlaps', async ({ page }) => {
	await page.goto('/time?day=2026-01-06');
	const rows = page.locator('form.editor .row:not(.labels):not(.billed)');
	const time = (i: number) => rows.nth(i).getByLabel('Zeit');
	const activity = (i: number) => rows.nth(i).getByLabel('Tätigkeit');
	const day = async () => {
		const list = [];
		for (let i = 0; i < (await rows.count()) - 1; i++)
			list.push(`${await time(i).inputValue()} ${await activity(i).inputValue()}`);
		return list;
	};

	await time(0).fill('12-17');
	await activity(0).fill('Lang');
	await time(1).fill('14-15');
	await activity(1).fill('Kurz');
	await time(2).click();
	await rows.nth(1).getByRole('button', { name: 'Vorrang' }).click();
	await expect.poll(day).toEqual(['12:00–14:00 Lang', '14-15 Kurz', '15:00–17:00 Lang']);
	await expect(page.getByRole('button', { name: 'Vorrang' })).toHaveCount(0);

	// Covering a booking completely asks first: cancelled, nothing changes
	await time(3).fill('13-16');
	await activity(3).fill('Mitte');
	await time(4).click();
	const covered = ['12:00–14:00 Lang', '13-16 Mitte', '14-15 Kurz', '15:00–17:00 Lang'];
	await expect.poll(day).toEqual(covered);
	let asked = '';
	page.once('dialog', (dialog) => {
		asked = dialog.message();
		void dialog.dismiss();
	});
	await rows.nth(1).getByRole('button', { name: 'Vorrang' }).click();
	await expect.poll(day).toEqual(covered);
	expect(asked).toContain('14:00–15:00 Kurz');

	page.once('dialog', (dialog) => void dialog.accept());
	await rows.nth(1).getByRole('button', { name: 'Vorrang' }).click();
	await expect.poll(day).toEqual(['12:00–13:00 Lang', '13-16 Mitte', '16:00–17:00 Lang']);

	await page.getByRole('button', { name: 'Tag speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();
});

test('lists the month newest first, by calendar week', async ({ page }) => {
	await page.goto('/time?day=2026-01-12');
	const rows = page.locator('form.editor .row:not(.labels):not(.billed)');
	await rows.nth(0).getByLabel('Zeit').fill('9-12');
	await rows.nth(0).getByLabel('Tätigkeit').fill('Neue Woche');
	await page.getByRole('button', { name: 'Tag speichern' }).click();
	await expect(page.getByText('Gespeichert.')).toBeVisible();

	await expect(page.locator('tr.week td:first-child')).toHaveText([
		'KW 312.01.–16.01.',
		'KW 205.01.–09.01.'
	]);
	const days = page.locator('tr.day td:first-child a:first-child');
	await expect
		.poll(() => days.evaluateAll((all) => all.map((a) => a.getAttribute('href'))))
		.toEqual(['?day=2026-01-12', '?day=2026-01-06', '?day=2026-01-05']);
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

test('leaves a detail out of the footer once it is unticked', async ({ page }) => {
	await page.goto('/invoices');
	await page.getByRole('link', { name: 'Entwurf' }).first().click();
	const address = page.getByRole('checkbox', { name: /Anschrift/ });
	await expect(address).toBeChecked();
	// Unticking saves the draft and reloads the preview with the new footer
	const pdf = page.waitForResponse((r) => /\/invoices\/\d+\/pdf\?v=.+\.1/.test(r.url()) && r.ok());
	await address.uncheck();
	await pdf;
	await page.reload();
	await expect(page.getByRole('checkbox', { name: /Anschrift/ })).not.toBeChecked();
	await expect(page.getByRole('checkbox', { name: /Name/ })).toBeChecked();
});

test("downloads an issued invoice's timesheet with a footer and times of its own", async ({
	page
}) => {
	await page.goto('/invoices');
	await page.locator('select[name=clientId]').selectOption({ label: 'Acme Testing GmbH' });
	await page.getByRole('button', { name: 'Neue Rechnung' }).click();
	await expect(page).toHaveURL(/\/invoices\/\d+$/);
	// January holds the hours the tests above booked
	await page.locator('input[name=periodFrom]').fill('2026-01-01');
	await page.locator('input[name=periodTo]').fill('2026-01-31');
	await expect(page.getByText('Erfasste Stunden im Zeitraum')).toBeVisible();
	page.once('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: 'Ausstellen' }).click();
	await expect(page.getByText('Ausgestellt.')).toBeVisible();

	// The footer chosen before carries over: the address stays out
	const download = page.getByRole('link', { name: 'Stundennachweis herunterladen' });
	await expect(download).toHaveAttribute('href', /footer=name,taxId,pages&times=0$/);

	// Each change previews the timesheet as it would download, without saving anything
	const preview = page.waitForResponse(
		(r) => r.url().includes('/timesheet?footer=name,taxId&times=0') && r.ok()
	);
	await page.getByRole('checkbox', { name: /Seitenzahlen/ }).uncheck();
	expect((await preview).headers()['content-type']).toBe('application/pdf');
	await page.getByRole('checkbox', { name: /Uhrzeiten/ }).check();
	await expect(download).toHaveAttribute('href', /footer=name,taxId&times=1$/);
	expect((await page.request.get((await download.getAttribute('href'))!)).ok()).toBe(true);

	await page.reload();
	await expect(page.getByRole('checkbox', { name: /Seitenzahlen/ })).toBeChecked();
});

test('opens every page', async ({ page }) => {
	for (const path of ['/', '/time', '/time/stats', '/clients', '/invoices', '/accounting']) {
		const response = await page.goto(path);
		expect(response?.ok(), path).toBe(true);
		await page.waitForLoadState('networkidle');
	}
});

test('gives wealth the receivables only with its token and only past Cloudflare', async ({
	page
}) => {
	const url = '/api/receivables';
	const bearer = { authorization: `Bearer ${RECEIVABLES_TOKEN}` };
	expect((await page.request.get(url)).status()).toBe(404);
	expect(
		(await page.request.get(url, { headers: { authorization: 'Bearer nope' } })).status()
	).toBe(404);
	expect(
		(
			await page.request.get(url, { headers: { ...bearer, 'cf-connecting-ip': '192.0.2.1' } })
		).status()
	).toBe(404);
	const answer = await page.request.get(url, { headers: bearer });
	expect(answer.status()).toBe(200);
	expect(await answer.json()).toMatchObject({
		invoiced: expect.any(Number),
		unbilled: expect.any(Number)
	});
});
