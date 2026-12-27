import { beforeEach, describe, expect, it } from 'vitest';
import { createClient, getClient } from './clients.ts';
import { dashboard } from './dashboard.ts';
import { openDb, type Db } from './db.ts';
import { createDraft, getInvoice, issue, markPaid, updateDraft } from './invoices.ts';
import { saveIssuer, setNextNumber } from './settings.ts';
import { addTime } from './time.ts';

let db: Db;
let clientId: number;

beforeEach(() => {
	db = openDb(':memory:');
	saveIssuer(db, {
		name: 'Example Dev LLC',
		address: ['100 Example Street'],
		taxIdLabel: 'EIN',
		taxId: '00-0000000',
		bank: [{ label: 'Bank', holder: 'Example Dev LLC', iban: 'BE00 0000', bic: 'X', bank: 'Y' }]
	});
	setNextNumber(db, '900001');
	clientId = createClient(db, {
		number: '10001',
		name: 'Muster Software GmbH',
		address: 'Musterstraße 1',
		vatId: null,
		hourlyRate: 60,
		tax: 'reverse-charge',
		vatRate: 19,
		dueDays: 14,
		banks: null
	});
});

async function issueOctober() {
	addTime(db, { clientId, day: '2026-10-02', hours: 10, description: 'API' });
	const id = createDraft(db, getClient(db, clientId)!);
	updateDraft(db, id, {
		...getInvoice(db, id)!,
		date: '2026-10-31',
		periodFrom: '2026-10-01',
		periodTo: '2026-10-31'
	});
	await issue(db, id, async () => new Uint8Array([37]));
	return id;
}

describe('dashboard', () => {
	it('shouldNameTheInvoiceAndItsDays_whenOverdue', async () => {
		const id = await issueOctober();
		expect(dashboard(db, '2026-11-26')).toMatchObject({
			unpaid: { amount: 600, invoices: 1 },
			overdue: [{ id, number: '900001', amount: 600, days: 12 }]
		});
	});

	it('shouldNotCallAnInvoiceOverdue_onItsLastDay', async () => {
		await issueOctober();
		expect(dashboard(db, '2026-11-14').overdue).toEqual([]);
	});

	it('shouldNotCallAnInvoiceOverdue_whenPaid', async () => {
		markPaid(db, await issueOctober(), '2026-11-10');
		expect(dashboard(db, '2026-11-26')).toMatchObject({
			unpaid: { amount: 0, invoices: 0 },
			overdue: []
		});
	});

	it('shouldAverageThisMonthsHours_overTheDaysWorked', () => {
		addTime(db, { clientId, day: '2026-10-30', hours: 8, description: 'API' });
		addTime(db, { clientId, day: '2026-11-02', hours: 4, description: 'API' });
		addTime(db, { clientId, day: '2026-11-02', hours: 3, description: 'Review' });
		addTime(db, { clientId, day: '2026-11-03', hours: 5, description: 'API' });
		expect(dashboard(db, '2026-11-26')).toMatchObject({
			unbilled: { amount: 1200, hours: 20 },
			month: { month: '2026-11', hours: 12, perDay: 6 }
		});
	});

	it('shouldHaveNoAverage_whenNothingIsTrackedThisMonth', () => {
		expect(dashboard(db, '2026-11-26').month).toEqual({ month: '2026-11', hours: 0, perDay: 0 });
	});
});
