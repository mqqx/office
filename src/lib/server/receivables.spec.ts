import { beforeEach, describe, expect, it } from 'vitest';
import { addBooking } from './accounting.ts';
import { createClient, getClient } from './clients.ts';
import { openDb, type Db } from './db.ts';
import { createDraft, getInvoice, issue, markPaid, updateDraft } from './invoices.ts';
import { receivables } from './receivables.ts';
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

describe('receivables', () => {
	it('shouldBeZero_whenNothingIsOpen', () => {
		expect(receivables(db)).toEqual({
			invoiced: 0,
			openInvoices: 0,
			unbilled: 0,
			unbilledHours: 0,
			unpricedHours: 0
		});
	});

	it('shouldCountIssuedInvoicesAndOpenBookings_whenNotYetPaid', async () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 10, description: 'API' });
		await issueOctober();
		addBooking(db, {
			clientId,
			description: 'Muster 2026-09',
			amount: 300,
			sentOn: '2026-09-30',
			bookedOn: null,
			period: '2026-09',
			hours: 5
		});
		addBooking(db, {
			clientId,
			description: 'Muster 2026-08',
			amount: 900,
			sentOn: '2026-08-31',
			bookedOn: '2026-09-10',
			period: '2026-08',
			hours: 15
		});
		expect(receivables(db)).toMatchObject({ invoiced: 900, openInvoices: 2, unbilled: 0 });
	});

	it('shouldDropAnInvoice_whenItIsPaid', async () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 10, description: 'API' });
		markPaid(db, await issueOctober(), '2026-11-10');
		expect(receivables(db).invoiced).toBe(0);
	});

	it('shouldValueUnbilledHoursAtTheRate_whenNotOnAnInvoice', () => {
		addTime(db, { clientId, day: '2026-11-02', hours: 2.5, description: 'API' });
		expect(receivables(db)).toMatchObject({ unbilled: 150, unbilledHours: 2.5, unpricedHours: 0 });
	});
});
