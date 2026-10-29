import { beforeEach, describe, expect, it } from 'vitest';
import {
	addBooking,
	deleteBooking,
	ledger,
	months,
	pastYears,
	setBooked,
	years
} from './accounting.ts';
import { createClient, getClient } from './clients.ts';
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

const sheetInvoice = (period: string, hours: number, sentOn: string, bookedOn: string | null) =>
	addBooking(db, {
		clientId,
		description: `Muster ${period}`,
		amount: hours * 60,
		sentOn,
		bookedOn,
		period,
		hours
	});

describe('ledger', () => {
	it('shouldShowTrackedHoursBeyondTheBilled_whenACapApplied', () => {
		addTime(db, { clientId, day: '2026-04-02', hours: 50, description: 'Arbeit' });
		addTime(db, { clientId, day: '2026-04-03', hours: 38, description: 'Arbeit' });
		sheetInvoice('2026-04', 80, '2026-04-30', '2026-05-15');

		expect(ledger(db)).toMatchObject([
			{ kind: 'income', amount: 4800, hours: 80, tracked: 88, bookedOn: '2026-05-15' }
		]);
	});

	it('shouldIncludeAppInvoices_whenIssued', async () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 2, description: 'API' });
		const id = createDraft(db, getClient(db, clientId)!);
		updateDraft(db, id, {
			...getInvoice(db, id)!,
			date: '2026-10-31',
			periodFrom: '2026-10-01',
			periodTo: '2026-10-31'
		});
		await issue(db, id, async () => new Uint8Array([37]));
		markPaid(db, id, '2026-11-10');

		expect(ledger(db)).toMatchObject([
			{
				source: 'invoice',
				description: '900001 Oktober 2026',
				amount: 120,
				period: '2026-10',
				hours: 2,
				tracked: 2,
				bookedOn: '2026-11-10'
			}
		]);
	});

	it('shouldSumYearsBySentAndPaidDay_whenInvoicesAndExpensesMix', () => {
		sheetInvoice('2025-12', 100, '2025-12-30', '2026-01-15');
		sheetInvoice('2026-01', 10, '2026-01-30', null);
		addBooking(db, {
			clientId: null,
			description: 'Versicherung',
			amount: -500,
			sentOn: null,
			bookedOn: '2026-01-10',
			period: null,
			hours: null
		});

		expect(years(ledger(db))).toEqual([
			{ year: '2026', income: 600, expenses: -500, hours: 10, tracked: 0 },
			{ year: '2025', income: 6000, expenses: 0, hours: 100, tracked: 0 }
		]);
	});

	it('shouldRecordPaymentAndDeletion_whenBookingChanges', () => {
		const id = sheetInvoice('2026-01', 10, '2026-01-30', null);
		setBooked(db, id, '2026-02-12');
		expect(ledger(db)[0].bookedOn).toBe('2026-02-12');

		deleteBooking(db, id);
		expect(ledger(db)).toEqual([]);
	});
});

describe('months', () => {
	it('shouldBillBySentAndReceiveByPaidMonth_whenAPaymentCrossesMonths', () => {
		sheetInvoice('2025-12', 100, '2025-12-30', '2026-01-15');
		sheetInvoice('2026-01', 10, '2026-01-30', '2026-02-12');
		sheetInvoice('2026-02', 20, '2026-02-27', null);
		addBooking(db, {
			clientId: null,
			description: 'Versicherung',
			amount: -500,
			sentOn: null,
			bookedOn: '2026-01-10',
			period: null,
			hours: null
		});

		expect(months(ledger(db), '2026', '2026-03')).toEqual([
			{ month: '2026-01', billed: 600, received: 6000 },
			{ month: '2026-02', billed: 1200, received: 600 },
			{ month: '2026-03', billed: 0, received: 0 }
		]);
	});
});

describe('pastYears', () => {
	it('shouldBillBySentAndReceiveByPaidYear_whenAPaymentCrossesYears', () => {
		sheetInvoice('2024-12', 50, '2024-12-30', '2025-01-15');
		sheetInvoice('2025-12', 100, '2025-12-30', '2026-01-15');
		sheetInvoice('2026-01', 10, '2026-01-30', null);
		addBooking(db, {
			clientId: null,
			description: 'Versicherung',
			amount: -500,
			sentOn: null,
			bookedOn: '2025-01-10',
			period: null,
			hours: null
		});

		expect(pastYears(ledger(db), '2026')).toEqual([
			{ year: '2025', billed: 6000, received: 3000 },
			{ year: '2024', billed: 3000, received: 0 }
		]);
	});
});
