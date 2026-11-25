import { beforeEach, describe, expect, it } from 'vitest';
import { changeRate, createClient, getClient, listRateChanges, updateClient } from './clients.ts';
import { openDb, type Db } from './db.ts';
import {
	cancel,
	createDraft,
	draftPdfData,
	duplicate,
	getInvoice,
	issue,
	listInvoices,
	MissingIssuer,
	NotADraft,
	timesheetPdfData,
	updateDraft
} from './invoices.ts';
import { getNextNumber, saveIssuer, setNextNumber } from './settings.ts';
import {
	addTime,
	listTime,
	markBilledOutside,
	replaceDay,
	statEntries,
	unbilledHours
} from './time.ts';

let db: Db;
let clientId: number;
const rendered: unknown[] = [];
const render = async (data: unknown) => {
	rendered.push(data);
	return new Uint8Array([37, 80, 68, 70]);
};

beforeEach(() => {
	db = openDb(':memory:');
	rendered.length = 0;
	saveIssuer(db, {
		name: 'Example Dev LLC',
		address: ['100 Example Street', 'Springfield'],
		taxIdLabel: 'EIN (US)',
		taxId: '00-0000000',
		bank: [
			{ label: 'Bevorzugt', holder: 'Example Dev LLC', iban: 'BE00 0000', bic: 'X', bank: 'Y' },
			{ label: 'Alternativ', holder: 'Example Dev LLC', iban: 'DE00 0000', bic: 'Z', bank: 'W' }
		]
	});
	setNextNumber(db, '900001');
	clientId = createClient(db, {
		number: '10001',
		name: 'Muster Software GmbH',
		address: 'Musterstraße 1\n12345 Musterstadt',
		vatId: 'DE000000000',
		hourlyRate: 60,
		tax: 'reverse-charge',
		vatRate: 19,
		dueDays: 14,
		banks: null
	});
});

function octoberDraft(): number {
	const id = createDraft(db, getClient(db, clientId)!);
	const draft = getInvoice(db, id)!;
	updateDraft(db, id, {
		...draft,
		date: '2026-10-31',
		periodFrom: '2026-10-01',
		periodTo: '2026-10-31'
	});
	return id;
}

describe('issuing', () => {
	it('shouldBillTrackedHoursOfThePeriod_whenIssued', async () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 7.25, description: 'API' });
		addTime(db, { clientId, day: '2026-10-20', hours: 0.5, description: 'Review' });
		addTime(db, { clientId, day: '2026-11-01', hours: 3, description: 'Next month' });
		const id = octoberDraft();

		const number = await issue(db, id, render);

		const invoice = getInvoice(db, id)!;
		expect(number).toBe('900001');
		expect(invoice.status).toBe('issued');
		expect(invoice.gross).toBe(465);
		expect(getNextNumber(db)).toBe('900002');
		const billed = listTime(db, '2026-10-01', '2026-11-30').map((e) => e.invoiceNumber);
		expect(billed).toEqual(['900001', '900001', null]);
	});

	it('shouldNotBillHoursTwice_whenSecondInvoiceCoversSamePeriod', async () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 4, description: 'API' });
		await issue(db, octoberDraft(), render);
		const second = octoberDraft();

		expect(getInvoice(db, second)!.gross).toBe(0);
	});

	it('shouldFollowTrackedHours_whenHoursAreBookedAfterTheDraftWasSaved', () => {
		const id = octoberDraft();
		addTime(db, { clientId, day: '2026-10-02', hours: 4, description: 'API' });

		expect(getInvoice(db, id)!.net).toBe(240);
		expect(listInvoices(db).find((i) => i.id === id)!.net).toBe(240);
	});

	it('shouldRefuseEdits_whenInvoiceIsIssued', async () => {
		const id = octoberDraft();
		await issue(db, id, render);

		expect(() => updateDraft(db, id, getInvoice(db, id)!)).toThrow(NotADraft);
	});

	it('shouldLeaveDraftUntouched_whenRenderingFails', async () => {
		const id = octoberDraft();

		await expect(issue(db, id, () => Promise.reject(new Error('typst')))).rejects.toThrow('typst');
		expect(getInvoice(db, id)!.status).toBe('draft');
		expect(getNextNumber(db)).toBe('900001');
	});

	it('shouldRefuse_whenIssuerIsMissing', async () => {
		db.exec("DELETE FROM setting WHERE key = 'issuer'");

		await expect(issue(db, octoberDraft(), render)).rejects.toThrow(MissingIssuer);
	});

	it('shouldFreeHoursAndKeepNumber_whenCancelled', async () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 4, description: 'API' });
		const id = octoberDraft();
		await issue(db, id, render);

		cancel(db, id);

		expect(getInvoice(db, id)!.number).toBe('900001');
		expect(listTime(db, '2026-10-01', '2026-10-31')[0].invoiceId).toBeNull();
	});
});

describe('timesheet', () => {
	it('shouldListExactlyTheBilledHours_whenHoursAreAddedAfterIssuing', async () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 4, description: 'API' });
		const id = octoberDraft();
		await issue(db, id, render);
		addTime(db, { clientId, day: '2026-10-30', hours: 2, description: 'Late entry' });

		const data = timesheetPdfData(db, getInvoice(db, id)!);

		expect(data.kind).toBe('timesheet');
		expect(data.invoice.number).toBe('900001');
		expect(data.invoice.timesheet).toEqual([{ date: '2026-10-02', hours: 4, description: 'API' }]);
	});

	it('shouldListTheHours_whenTheInvoiceDoesNotAttachThem', () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 4, description: 'API' });
		const id = octoberDraft();
		updateDraft(db, id, { ...getInvoice(db, id)!, attachTimesheet: false });

		const data = timesheetPdfData(db, getInvoice(db, id)!);

		expect(data.invoice.draft).toBe(true);
		expect(data.invoice.timesheet).toHaveLength(1);
	});

	it('shouldListStartAndEnd_whenTheClientWantsTimes', () => {
		addTime(db, {
			clientId,
			day: '2026-10-02',
			hours: 3,
			description: 'API',
			start: '09:00',
			end: '12:00'
		});
		addTime(db, { clientId, day: '2026-10-02', hours: 1, description: 'Call' });
		updateClient(db, clientId, { ...getClient(db, clientId)!, timesheetTimes: true });
		const id = octoberDraft();

		expect(timesheetPdfData(db, getInvoice(db, id)!).invoice.timesheet).toEqual([
			{ date: '2026-10-02', hours: 3, description: 'API', start: '09:00', end: '12:00' },
			{ date: '2026-10-02', hours: 1, description: 'Call' }
		]);
	});

	it('shouldLeaveTimesOut_whenTheClientDoesNotWantThem', () => {
		addTime(db, {
			clientId,
			day: '2026-10-02',
			hours: 3,
			description: 'API',
			start: '09:00',
			end: '12:00'
		});
		const id = octoberDraft();

		expect(timesheetPdfData(db, getInvoice(db, id)!).invoice.timesheet).toEqual([
			{ date: '2026-10-02', hours: 3, description: 'API' }
		]);
	});

	it('shouldFollowTheDownloadsChoiceOfTimes_overTheClients', () => {
		addTime(db, {
			clientId,
			day: '2026-10-02',
			hours: 3,
			description: 'API',
			start: '09:00',
			end: '12:00'
		});
		const id = octoberDraft();
		const sheet = (times?: boolean) =>
			timesheetPdfData(db, getInvoice(db, id)!, times).invoice.timesheet;

		expect(sheet(true)).toEqual([
			{ date: '2026-10-02', hours: 3, description: 'API', start: '09:00', end: '12:00' }
		]);
		updateClient(db, clientId, { ...getClient(db, clientId)!, timesheetTimes: true });
		expect(sheet(false)).toEqual([{ date: '2026-10-02', hours: 3, description: 'API' }]);
	});

	it('shouldListNothing_whenCancelled', async () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 4, description: 'API' });
		const id = octoberDraft();
		await issue(db, id, render);
		cancel(db, id);

		expect(timesheetPdfData(db, getInvoice(db, id)!).invoice.timesheet).toBeUndefined();
	});
});

describe('duplicate', () => {
	it('shouldShiftPeriodAndCountInstalment_whenDuplicatingMonthlyFee', () => {
		const id = octoberDraft();
		updateDraft(db, id, {
			...getInvoice(db, id)!,
			items: [
				{
					description: 'Betrieb und Support',
					detail: 'Monat 3 von 24',
					quantity: 1,
					unit: 'Monat',
					price: 210
				}
			]
		});

		const copy = getInvoice(db, duplicate(db, id))!;

		expect(copy.status).toBe('draft');
		expect([copy.periodFrom, copy.periodTo, copy.date]).toEqual([
			'2026-11-01',
			'2026-11-30',
			'2026-11-30'
		]);
		expect(copy.items[0].detail).toBe('Monat 4 von 24');
		expect(copy.gross).toBe(210);
	});
});

describe('footer', () => {
	it('shouldShowEveryDetail_whenTheInvoiceChoseNone', () => {
		const data = draftPdfData(db, getInvoice(db, octoberDraft())!);

		expect(data.issuer.footer).toEqual([
			'Example Dev LLC',
			'100 Example Street, Springfield',
			'EIN (US) 00-0000000'
		]);
	});

	it('shouldShowOnlyTheChosenDetails_inInvoiceAndTimesheet', () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 4, description: 'API' });
		const id = octoberDraft();
		updateDraft(db, id, { ...getInvoice(db, id)!, footer: ['name'] });

		expect(draftPdfData(db, getInvoice(db, id)!).issuer.footer).toEqual(['Example Dev LLC']);
		expect(timesheetPdfData(db, getInvoice(db, id)!).issuer.footer).toEqual(['Example Dev LLC']);
	});

	it('shouldNumberThePages_onlyWhenChosen', () => {
		const id = octoberDraft();
		expect(draftPdfData(db, getInvoice(db, id)!).issuer['page-numbers']).toBe(true);

		updateDraft(db, id, { ...getInvoice(db, id)!, footer: ['name'] });
		expect(draftPdfData(db, getInvoice(db, id)!).issuer['page-numbers']).toBe(false);

		updateDraft(db, id, { ...getInvoice(db, id)!, footer: ['pages'] });
		expect(draftPdfData(db, getInvoice(db, id)!).issuer['page-numbers']).toBe(true);
	});

	it('shouldCarryTheChoiceOver_whenTheNextInvoiceIsCreatedOrCopied', () => {
		const id = octoberDraft();
		updateDraft(db, id, { ...getInvoice(db, id)!, footer: [] });

		expect(getInvoice(db, duplicate(db, id))!.footer).toEqual([]);
		expect(getInvoice(db, createDraft(db, getClient(db, clientId)!))!.footer).toEqual([]);
	});
});

describe('bank accounts', () => {
	const printedIbans = (id: number) =>
		(draftPdfData(db, getInvoice(db, id)!).issuer.bank as { iban: string }[]).map((b) => b.iban);

	it('shouldListAllAccounts_whenNothingWasChosen', () => {
		expect(printedIbans(octoberDraft())).toEqual(['BE00 0000', 'DE00 0000']);
	});

	it('shouldStartWithClientsAccounts_whenDraftIsCreated', () => {
		db.prepare('UPDATE client SET banks = ? WHERE id = ?').run('["DE000000"]', clientId);

		expect(printedIbans(octoberDraft())).toEqual(['DE00 0000']);
	});

	it('shouldKeepInvoicesChoice_whenDuplicating', () => {
		const id = octoberDraft();
		updateDraft(db, id, { ...getInvoice(db, id)!, banks: ['BE000000'] });

		expect(printedIbans(duplicate(db, id))).toEqual(['BE00 0000']);
	});
});

describe('girocode', () => {
	type Data = { invoice: { girocode?: { payload: string; svg: string } } };
	const lines = (data: unknown) => (data as Data).invoice.girocode!.payload.split('\n');

	it('shouldAskForTheGrossToTheFirstAccount_whenIssued', async () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 7.75, description: 'API' });

		await issue(db, octoberDraft(), render);

		const [, , , , bic, holder, iban, amount, , , reference] = lines(rendered[0]);
		expect([bic, holder, iban, amount]).toEqual(['X', 'Example Dev LLC', 'BE000000', 'EUR465.00']);
		expect(reference).toBe('Kundennummer 10001 - Rechnungsnummer 900001');
		expect((rendered[0] as Data).invoice.girocode!.svg).toMatch(/^<svg /);
	});

	it('shouldIncludeVat_whenInvoiceChargesIt', () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 10, description: 'API' });
		const id = octoberDraft();
		updateDraft(db, id, { ...getInvoice(db, id)!, tax: 'vat', vatRate: 19 });

		expect(lines(draftPdfData(db, getInvoice(db, id)!))[7]).toBe('EUR714.00');
	});

	it('shouldUseTheFirstChosenAccount_whenInvoiceListsOnlySome', () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 1, description: 'API' });
		const id = octoberDraft();
		updateDraft(db, id, { ...getInvoice(db, id)!, banks: ['DE000000'] });

		expect(lines(draftPdfData(db, getInvoice(db, id)!))[6]).toBe('DE000000');
	});

	it('shouldLeaveTheCodeOut_whenThereIsNothingToPay', () => {
		const data = draftPdfData(db, getInvoice(db, octoberDraft())!) as Data;

		expect(data.invoice.girocode).toBeUndefined();
	});

	it('shouldLeaveTheCodeOut_ofTheTimesheet', () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 1, description: 'API' });

		const data = timesheetPdfData(db, getInvoice(db, octoberDraft())!) as unknown as Data;

		expect(data.invoice.girocode).toBeUndefined();
	});
});

describe('day editor', () => {
	it('shouldReplaceOnlyUnbilledEntries_whenDayIsSaved', async () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 4, description: 'API' });
		await issue(db, octoberDraft(), render);
		addTime(db, { clientId, day: '2026-10-02', hours: 1, description: 'Old' });

		replaceDay(db, '2026-10-02', [
			{
				clientId,
				hours: 1.5,
				description: 'Review',
				topic: 'Intern',
				start: '09:00',
				end: '10:30'
			},
			{ clientId, hours: 0.25, description: 'Call' }
		]);

		const day = listTime(db, '2026-10-02', '2026-10-02');
		expect(day.map((e) => [e.description, e.hours, e.invoiceNumber])).toEqual([
			['API', 4, '900001'],
			['Review', 1.5, null],
			['Call', 0.25, null]
		]);
		expect(day[1]).toMatchObject({ topic: 'Intern', start: '09:00', end: '10:30' });
	});

	it('shouldPrefixTheTopic_whenTimesheetIsAttached', () => {
		addTime(db, { clientId, day: '2026-10-02', hours: 2, description: 'Review', topic: 'Intern' });

		const data = draftPdfData(db, getInvoice(db, octoberDraft())!);

		expect(data.invoice.timesheet).toEqual([
			{ date: '2026-10-02', hours: 2, description: 'Intern: Review' }
		]);
	});
});

describe('billed outside the app', () => {
	it('shouldNotBillHoursAgain_whenMarkedAsBilledOutside', () => {
		addTime(db, { clientId, day: '2026-09-30', hours: 3, description: 'Sept' });
		addTime(db, { clientId, day: '2026-10-01', hours: 2, description: 'Okt' });

		expect(markBilledOutside(db, clientId, '2026-09-30')).toBe(1);

		const id = createDraft(db, getClient(db, clientId)!);
		updateDraft(db, id, {
			...getInvoice(db, id)!,
			periodFrom: '2026-09-01',
			periodTo: '2026-10-31'
		});
		expect(getInvoice(db, id)!.net).toBe(120);
		expect(unbilledHours(db)[0].hours).toBe(2);
	});

	it('shouldValueUnbilledHoursAtTheRateOfTheirDay_whenTheRateChanged', () => {
		addTime(db, { clientId, day: '2026-09-30', hours: 2, description: 'Alt' });
		addTime(db, { clientId, day: '2026-10-01', hours: 1, description: 'Neu' });
		db.prepare('INSERT INTO client_rate VALUES (?, ?, ?)').run(clientId, '2026-10-01', 50);

		expect(unbilledHours(db)[0]).toMatchObject({ hours: 3, value: 2 * 50 + 60 });
	});

	it('shouldKeepMarkedEntries_whenDayIsSaved', () => {
		addTime(db, { clientId, day: '2026-09-30', hours: 3, description: 'Sept' });
		markBilledOutside(db, clientId, '2026-09-30');

		replaceDay(db, '2026-09-30', []);

		expect(listTime(db, '2026-09-30', '2026-09-30')).toMatchObject([
			{ description: 'Sept', billedOutside: true, invoiceId: null }
		]);
	});
});

describe('rate changes', () => {
	const rates = () => statEntries(db, '2000-01-01', '2100-12-31', null).map((e) => [e.day, e.rate]);

	beforeEach(() => {
		for (const day of ['2023-05-31', '2023-06-01', '2026-12-31', '2027-01-01'])
			addTime(db, { clientId, day, hours: 1, description: 'Arbeit' });
	});

	it('shouldValueHoursAtTheRateOfTheirDay_whenRateChanged', () => {
		changeRate(db, clientId, { changedOn: '2027-01-01', rate: 70, rateBefore: 60 });

		expect(getClient(db, clientId)!.hourlyRate).toBe(70);
		expect(rates()).toEqual([
			['2023-05-31', 60],
			['2023-06-01', 60],
			['2026-12-31', 60],
			['2027-01-01', 70]
		]);
	});

	it('shouldFillInTheHistory_whenAnEarlierChangeIsAdded', () => {
		changeRate(db, clientId, { changedOn: '2027-01-01', rate: 70, rateBefore: 60 });
		changeRate(db, clientId, { changedOn: '2023-06-01', rate: 60, rateBefore: 50 });

		expect(getClient(db, clientId)!.hourlyRate).toBe(70);
		expect(rates().map(([, rate]) => rate)).toEqual([50, 60, 60, 70]);
		expect(listRateChanges(db, clientId)).toEqual([
			{ changedOn: '2023-06-01', rateBefore: 50, rate: 60 },
			{ changedOn: '2027-01-01', rateBefore: 60, rate: 70 }
		]);
	});
});
