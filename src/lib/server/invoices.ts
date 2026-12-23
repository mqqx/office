import { selectBanks, type BankSelection } from '#lib/banks.ts';
import { girocode, qrSvg } from '#lib/epc.ts';
import { footerLine, showsInFooter, type FooterSelection } from '#lib/footer.ts';
import { addDays, formatMonth, monthOf, monthPeriod, nextPeriod, today } from '#lib/days.ts';
import {
	nextInstalment,
	nextNumber,
	resolveItems,
	totals,
	type Item,
	type Status,
	type Tax
} from '#lib/invoice.ts';
import { missingForXrechnung, missingForZugferd } from '#lib/einvoice.ts';
import { addressLines, getClient, printedAddress, type Client } from './clients.ts';
import type { Db } from './db.ts';
import { toCii, type EInvoice } from './einvoice.ts';
import { getIssuer, getNextNumber, setNextNumber, type Issuer } from './settings.ts';
import { timeForInvoice, type TimeEntry } from './time.ts';

export interface Invoice {
	id: number;
	clientId: number;
	clientName: string;
	number: string | null;
	status: Status;
	date: string;
	periodFrom: string | null;
	periodTo: string | null;
	title: string | null;
	intro: string | null;
	note: string | null;
	tax: Tax;
	vatRate: number;
	dueDays: number;
	attachTimesheet: boolean;
	banks: BankSelection;
	/** Sender details in the footer of the invoice and its timesheet */
	footer: FooterSelection;
	items: Item[];
	net: number;
	gross: number;
	issuedAt: string | null;
	paidOn: string | null;
}

export type DraftInput = Pick<
	Invoice,
	| 'date'
	| 'periodFrom'
	| 'periodTo'
	| 'title'
	| 'intro'
	| 'note'
	| 'tax'
	| 'vatRate'
	| 'dueDays'
	| 'attachTimesheet'
	| 'banks'
	| 'footer'
	| 'items'
>;

export class NotADraft extends Error {}
export class MissingIssuer extends Error {}

const SELECT = `SELECT i.id, i.client_id AS clientId, c.name AS clientName, i.number, i.status,
	i.date, i.period_from AS periodFrom, i.period_to AS periodTo, i.title, i.intro, i.note, i.tax,
	i.vat_rate AS vatRate, i.due_days AS dueDays, i.attach_timesheet AS attachTimesheet, i.banks, i.footer, i.items,
	i.net, i.gross, i.issued_at AS issuedAt, i.paid_on AS paidOn
	FROM invoice i JOIN client c ON c.id = i.client_id`;

const toInvoice = (row: Record<string, unknown>) =>
	({
		...row,
		attachTimesheet: row.attachTimesheet === 1,
		banks: row.banks ? JSON.parse(row.banks as string) : null,
		footer: row.footer ? JSON.parse(row.footer as string) : null,
		items: JSON.parse(row.items as string)
	}) as unknown as Invoice;

/**
 * A draft's amounts follow its tracked hours, which change without the draft being saved,
 * so they are worked out whenever it is read. Issued invoices keep the amounts they were issued with.
 */
function withTotals(db: Db, invoice: Invoice): Invoice {
	if (invoice.status !== 'draft') return invoice;
	const hours = invoiceTime(db, invoice).reduce((sum, e) => sum + e.hours, 0);
	const { net, gross } = totals(resolveItems(invoice.items, hours), invoice.tax, invoice.vatRate);
	return { ...invoice, net, gross };
}

export function listInvoices(db: Db): Invoice[] {
	return db
		.prepare(`${SELECT} ORDER BY i.status = 'draft' DESC, i.date DESC, i.number DESC`)
		.all()
		.map((row) => withTotals(db, toInvoice(row)));
}

export function getInvoice(db: Db, id: number): Invoice | null {
	const row = db.prepare(`${SELECT} WHERE i.id = ?`).get(id);
	return row ? withTotals(db, toInvoice(row)) : null;
}

/** The hours an invoice bills: those tracked for its client in its period */
export function invoiceTime(db: Db, invoice: Invoice): TimeEntry[] {
	if (!invoice.periodFrom || !invoice.periodTo) return [];
	if (!invoice.items.some((item) => item.fromTime)) return [];
	return timeForInvoice(db, invoice.clientId, invoice.periodFrom, invoice.periodTo, invoice.id);
}

/** A new draft for this month, with the client's hourly rate as a first position */
export function createDraft(db: Db, client: Client): number {
	const period = monthPeriod(monthOf(today()));
	const items: Item[] = client.hourlyRate
		? [
				{
					description: 'Softwareentwicklung',
					quantity: 0,
					unit: 'Std.',
					price: client.hourlyRate,
					fromTime: true
				}
			]
		: [];
	return insertDraft(db, client.id, {
		date: period.to,
		periodFrom: period.from,
		periodTo: period.to,
		title: null,
		intro: null,
		note: null,
		tax: client.tax,
		vatRate: client.vatRate,
		dueDays: client.dueDays,
		attachTimesheet: true,
		banks: client.banks,
		footer: lastFooter(db, client.id),
		items
	});
}

/** The footer of the client's latest invoice, so a choice made once carries over to the next */
function lastFooter(db: Db, clientId: number): FooterSelection {
	const row = db
		.prepare('SELECT footer FROM invoice WHERE client_id = ? ORDER BY id DESC LIMIT 1')
		.get(clientId) as { footer: string | null } | undefined;
	return row?.footer ? JSON.parse(row.footer) : null;
}

function insertDraft(db: Db, clientId: number, input: DraftInput): number {
	const { lastInsertRowid } = db
		.prepare(
			`INSERT INTO invoice (client_id, date, period_from, period_to, title, intro, note, tax,
				vat_rate, due_days, attach_timesheet, banks, footer, items)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(
			clientId,
			input.date,
			input.periodFrom,
			input.periodTo,
			input.title,
			input.intro,
			input.note,
			input.tax,
			input.vatRate,
			input.dueDays,
			input.attachTimesheet ? 1 : 0,
			input.banks && JSON.stringify(input.banks),
			input.footer && JSON.stringify(input.footer),
			JSON.stringify(input.items)
		);
	return Number(lastInsertRowid);
}

export function updateDraft(db: Db, id: number, input: DraftInput) {
	const { changes } = db
		.prepare(
			`UPDATE invoice SET date = ?, period_from = ?, period_to = ?, title = ?, intro = ?, note = ?,
				tax = ?, vat_rate = ?, due_days = ?, attach_timesheet = ?, banks = ?, footer = ?, items = ?
			 WHERE id = ? AND status = 'draft'`
		)
		.run(
			input.date,
			input.periodFrom,
			input.periodTo,
			input.title,
			input.intro,
			input.note,
			input.tax,
			input.vatRate,
			input.dueDays,
			input.attachTimesheet ? 1 : 0,
			input.banks && JSON.stringify(input.banks),
			input.footer && JSON.stringify(input.footer),
			JSON.stringify(input.items),
			id
		);
	if (!changes) throw new NotADraft();
}

export function deleteDraft(db: Db, id: number) {
	db.prepare("DELETE FROM invoice WHERE id = ? AND status = 'draft'").run(id);
}

const compact = <T extends Record<string, unknown>>(value: T) =>
	Object.fromEntries(
		Object.entries(value).filter(([, v]) => v !== null && v !== undefined && v !== '')
	);

/**
 * The QR code a banking app fills a transfer from: the gross to the first account the invoice
 * lists, with its Verwendungszweck. None when there is nothing to pay.
 */
function paymentCode(bank: Issuer['bank'][number] | undefined, amount: number, reference: string) {
	const payload =
		bank && girocode({ holder: bank.holder, iban: bank.iban, bic: bank.bic, amount, reference });
	return payload ? { payload, svg: qrSvg(payload) } : null;
}

/** The Verwendungszweck, with a plain hyphen that every bank's character set has */
const paymentReference = (client: Client, number: string) =>
	`Kundennummer ${client.number} - Rechnungsnummer ${number}`;

/** Everything the PDF shows, in the shape invoice/app.typ reads */
export function pdfData(
	issuer: Issuer,
	client: Client,
	invoice: Invoice,
	time: TimeEntry[],
	number: string | null,
	{ withPaymentCode = true } = {}
) {
	const hours = time.reduce((sum, e) => sum + e.hours, 0);
	const items = resolveItems(invoice.items, hours);
	const banks = selectBanks(issuer.bank, invoice.banks);
	const reference = paymentReference(client, number ?? 'Entwurf');
	return {
		issuer: compact({
			name: issuer.name,
			address: issuer.address,
			'tax-id-label': issuer.taxIdLabel,
			'tax-id': issuer.taxId,
			email: issuer.email,
			website: issuer.website,
			signature: issuer.signature,
			bank: banks,
			footer: footerLine(issuer, invoice.footer),
			'page-numbers': showsInFooter(invoice.footer, 'pages')
		}),
		invoice: compact({
			draft: number === null,
			number: number ?? 'Entwurf',
			date: invoice.date,
			period:
				invoice.periodFrom && invoice.periodTo
					? { from: invoice.periodFrom, to: invoice.periodTo }
					: null,
			title: invoice.title,
			intro: invoice.intro,
			note: invoice.note,
			'due-days': invoice.dueDays,
			tax: invoice.tax,
			'vat-rate': invoice.vatRate,
			client: compact({
				number: client.number,
				name: client.name,
				address: printedAddress(client),
				'vat-id': client.vatId
			}),
			items: items.map((item) =>
				compact({
					description: item.description,
					detail: item.detail,
					quantity: item.quantity,
					unit: item.unit,
					price: item.price
				})
			),
			timesheet:
				invoice.attachTimesheet && time.length
					? time.map((e) =>
							compact({
								date: e.day,
								hours: e.hours,
								description: e.topic ? `${e.topic}: ${e.description}` : e.description,
								start: client.timesheetTimes ? e.start : null,
								end: client.timesheetTimes ? e.end : null
							})
						)
					: null,
			girocode: withPaymentCode
				? paymentCode(banks[0], totals(items, invoice.tax, invoice.vatRate).gross, reference)
				: null
		})
	};
}

/** The invoice as an e-invoice carries it; null while details for a valid one are missing */
function einvoice(
	issuer: Issuer,
	client: Client,
	invoice: Invoice,
	time: TimeEntry[],
	number: string
): EInvoice | null {
	if (missingForZugferd(issuer, client, invoice.tax).length) return null;
	const hours = time.reduce((sum, e) => sum + e.hours, 0);
	return {
		number,
		date: invoice.date,
		dueDate: dueDate(invoice),
		period:
			invoice.periodFrom && invoice.periodTo
				? { from: invoice.periodFrom, to: invoice.periodTo }
				: null,
		note: invoice.note,
		tax: invoice.tax,
		vatRate: invoice.vatRate,
		reference: paymentReference(client, number),
		items: resolveItems(invoice.items, hours),
		seller: {
			name: issuer.name,
			address: [issuer.street!],
			postcode: issuer.postcode!,
			city: issuer.city!,
			country: issuer.country!,
			taxId: issuer.taxId
		},
		buyer: {
			name: client.name,
			address: addressLines(client.address),
			postcode: client.postcode!,
			city: client.city!,
			country: client.country,
			number: client.number,
			vatId: client.vatId
		},
		banks: selectBanks(issuer.bank, invoice.banks)
	};
}

/** What a draft would look like right now, marked as a draft */
export function draftPdfData(db: Db, invoice: Invoice) {
	const issuer = getIssuer(db);
	if (!issuer) throw new MissingIssuer();
	const client = getClient(db, invoice.clientId)!;
	return pdfData(issuer, client, invoice, invoiceTime(db, invoice), null);
}

/**
 * The hours a timesheet of this invoice lists: a draft's as they stand, an issued invoice's
 * exactly those it billed, none once cancelled since its hours are free again.
 */
export function timesheetTime(db: Db, invoice: Invoice): TimeEntry[] {
	if (invoice.status === 'cancelled') return [];
	const time = invoiceTime(db, invoice);
	return invoice.status === 'draft' ? time : time.filter((e) => e.invoiceId === invoice.id);
}

/**
 * The invoice's timesheet as a document of its own, to send along with the invoice; `times`
 * overrides the client's choice of listing start and end for this one document
 */
export function timesheetPdfData(db: Db, invoice: Invoice, times?: boolean) {
	const issuer = getIssuer(db);
	if (!issuer) throw new MissingIssuer();
	const stored = getClient(db, invoice.clientId)!;
	const client = { ...stored, timesheetTimes: times ?? stored.timesheetTimes };
	const data = pdfData(
		issuer,
		client,
		{ ...invoice, attachTimesheet: true },
		timesheetTime(db, invoice),
		invoice.status === 'draft' ? null : invoice.number,
		{ withPaymentCode: false }
	);
	return { kind: 'timesheet', ...data };
}

/**
 * Turns a draft into an invoice: the next number, the PDF rendered once and kept, the data
 * behind it frozen, and the tracked hours marked as billed by it.
 */
export async function issue(
	db: Db,
	id: number,
	render: (data: object) => Promise<Uint8Array>
): Promise<string> {
	const invoice = getInvoice(db, id);
	if (!invoice || invoice.status !== 'draft') throw new NotADraft();
	const issuer = getIssuer(db);
	if (!issuer) throw new MissingIssuer();
	const client = getClient(db, invoice.clientId)!;
	const time = invoiceTime(db, invoice);
	const number = getNextNumber(db);
	const structured = einvoice(issuer, client, invoice, time, number);
	const data = {
		...pdfData(issuer, client, invoice, time, number),
		...(structured && { einvoice: structured, zugferd: toCii(structured) })
	};
	const pdf = await render(data);
	const { net, gross } = invoice;

	db.exec('BEGIN');
	try {
		const { changes } = db
			.prepare(
				`UPDATE invoice SET status = 'issued', number = ?, snapshot = ?, pdf = ?, net = ?, gross = ?,
					issued_at = datetime('now') WHERE id = ? AND status = 'draft'`
			)
			.run(number, JSON.stringify(data), pdf, net, gross, id);
		if (!changes) throw new NotADraft();
		const bill = db.prepare(
			'UPDATE time_entry SET invoice_id = ? WHERE id = ? AND invoice_id IS NULL'
		);
		for (const entry of time) bill.run(id, entry.id);
		setNextNumber(db, nextNumber(number));
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
	return number;
}

export function issuedPdf(db: Db, id: number): Uint8Array | null {
	const row = db.prepare('SELECT pdf FROM invoice WHERE id = ? AND pdf IS NOT NULL').get(id) as
		{ pdf: Uint8Array } | undefined;
	return row?.pdf ?? null;
}

/** The invoice as issued, in e-invoice terms; null when it was issued as a plain PDF */
function issuedEinvoice(db: Db, id: number): EInvoice | null {
	const row = db
		.prepare("SELECT snapshot ->> '$.einvoice' AS einvoice FROM invoice WHERE id = ?")
		.get(id) as { einvoice: string | null } | undefined;
	return row?.einvoice ? JSON.parse(row.einvoice) : null;
}

/** What an issued invoice still needs to be downloaded as XRechnung; null when it cannot be one */
export function missingToExport(db: Db, invoice: Invoice) {
	const issuer = getIssuer(db);
	if (!issuer || !issuedEinvoice(db, invoice.id)) return null;
	return missingForXrechnung(issuer, getClient(db, invoice.clientId)!);
}

/**
 * An issued invoice as XRechnung. What it bills is what was issued; whom to ask and where it goes
 * come from today's settings and client, as a client often names its Leitweg-ID only afterwards.
 */
export function xrechnung(db: Db, invoice: Invoice): string | null {
	const issued = issuedEinvoice(db, invoice.id);
	if (!issued || missingToExport(db, invoice)?.length !== 0) return null;
	const issuer = getIssuer(db)!;
	const client = getClient(db, invoice.clientId)!;
	return toCii(issued, {
		contact: {
			name: issuer.signature ?? issuer.name,
			phone: issuer.phone!,
			email: issuer.email!
		},
		buyerEmail: client.email!,
		buyerReference: client.buyerReference ?? client.number
	});
}

export function markPaid(db: Db, id: number, day: string | null) {
	db.prepare(
		`UPDATE invoice SET status = CASE WHEN ? IS NULL THEN 'issued' ELSE 'paid' END, paid_on = ?
		 WHERE id = ? AND status IN ('issued', 'paid')`
	).run(day, day, id);
}

/**
 * Voids an issued invoice. It keeps its number, so the series has no gaps, and its hours
 * become billable again.
 */
export function cancel(db: Db, id: number) {
	db.exec('BEGIN');
	try {
		db.prepare("UPDATE invoice SET status = 'cancelled' WHERE id = ? AND status = 'issued'").run(
			id
		);
		db.prepare('UPDATE time_entry SET invoice_id = NULL WHERE invoice_id = ?').run(id);
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

/** Next month's draft from this invoice: period moved on, instalments counted on */
export function duplicate(db: Db, id: number): number {
	const source = getInvoice(db, id)!;
	const period =
		source.periodFrom && source.periodTo
			? nextPeriod({ from: source.periodFrom, to: source.periodTo })
			: null;
	const shiftedTitle =
		source.title && period && source.periodFrom
			? source.title.replace(
					formatMonth(monthOf(source.periodFrom)),
					formatMonth(monthOf(period.from))
				)
			: source.title;
	return insertDraft(db, source.clientId, {
		date: period?.to ?? today(),
		periodFrom: period?.from ?? null,
		periodTo: period?.to ?? null,
		title: shiftedTitle ? nextInstalment(shiftedTitle) : null,
		intro: source.intro,
		note: source.note,
		tax: source.tax,
		vatRate: source.vatRate,
		dueDays: source.dueDays,
		attachTimesheet: source.attachTimesheet,
		banks: source.banks,
		footer: source.footer,
		items: source.items.map((item) => ({
			...item,
			description: nextInstalment(item.description),
			detail: item.detail ? nextInstalment(item.detail) : item.detail
		}))
	});
}

export const dueDate = (invoice: Invoice) => addDays(invoice.date, invoice.dueDays);
