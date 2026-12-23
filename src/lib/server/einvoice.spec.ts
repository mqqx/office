import { inflateSync } from 'node:zlib';
import { beforeEach, describe, expect, it } from 'vitest';
import { missingForXrechnung, missingForZugferd } from '#lib/einvoice.ts';
import { createClient, getClient, updateClient } from './clients.ts';
import { openDb, type Db } from './db.ts';
import {
	createDraft,
	getInvoice,
	issue,
	issuedPdf,
	updateDraft,
	xrechnung,
	type DraftInput
} from './invoices.ts';
import { renderPdf, UnprintableText } from './pdf.ts';
import { getIssuer, saveIssuer, setNextNumber, type Issuer } from './settings.ts';

let db: Db;
let clientId: number;

const ISSUER: Issuer = {
	name: 'Example & Sons LLC',
	address: ['100 Example Street', 'Springfield, FL 00000, USA'],
	taxIdLabel: 'EIN (US)',
	taxId: '00-0000000',
	email: 'billing@example.com',
	signature: 'Tom Tester',
	street: '100 Example Street',
	postcode: '00000',
	city: 'Springfield',
	country: 'US',
	phone: '+1 555 0100',
	bank: [
		{
			label: 'Bevorzugt',
			holder: 'Example & Sons LLC',
			iban: 'BE68 5390 0754 7034',
			bic: 'EXAMPLEBXXX',
			bank: 'Example Bank SA'
		}
	]
};

beforeEach(() => {
	db = openDb(':memory:');
	saveIssuer(db, ISSUER);
	setNextNumber(db, '900001');
	clientId = createClient(db, {
		number: '10001',
		name: 'Muster Software GmbH',
		address: 'z. Hd. Tom Tester\nMusterstraße 1',
		postcode: '12345',
		city: 'Musterstadt',
		country: 'DE',
		email: 'rechnung@example.com',
		buyerReference: '04011000-12345-03',
		vatId: 'DE111111111',
		hourlyRate: 60,
		tax: 'reverse-charge',
		vatRate: 19,
		dueDays: 14,
		banks: null
	});
});

const SUPPORT = { description: 'Betrieb & Support', quantity: 1.5, unit: 'Monat', price: 210 };

async function issued(changes: Partial<DraftInput> = {}): Promise<number> {
	const id = createDraft(db, getClient(db, clientId)!);
	updateDraft(db, id, {
		...getInvoice(db, id)!,
		date: '2026-10-31',
		periodFrom: '2026-10-01',
		periodTo: '2026-10-31',
		items: [SUPPORT],
		...changes
	});
	await issue(db, id, renderPdf);
	return id;
}

const xml = (id: number) => xrechnung(db, getInvoice(db, id)!)!;
const values = (text: string, element: string) =>
	[...text.matchAll(new RegExp(`<ram:${element}(?: [^>]*)?>([^<]*)</ram:${element}>`, 'g'))].map(
		(m) => m[1]
	);

/** The invoice inside a PDF, found the way a reader does: the file named factur-x.xml */
function embedded(pdf: Uint8Array): string | null {
	const text = Buffer.from(pdf).toString('latin1');
	if (!text.includes('/UF(factur-x.xml)')) return null;
	for (const match of text.matchAll(/<<[^\n]*\/Type\/EmbeddedFile[\s\S]*?stream\r?\n/g)) {
		const start = match.index + match[0].length;
		const data = Buffer.from(pdf).subarray(start, text.indexOf('endstream', start));
		return (match[0].includes('FlateDecode') ? inflateSync(data) : data).toString('utf8');
	}
	return null;
}

describe('ZUGFeRD', () => {
	it('shouldEmbedTheInvoiceAndMarkThePdf_whenIssued', async () => {
		const pdf = issuedPdf(db, await issued())!;
		const text = Buffer.from(pdf).toString('utf8');

		expect(text).toContain('<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>');
		expect(text).toContain('<pdfaid:part>3</pdfaid:part>');
		const invoice = embedded(pdf)!;
		expect(invoice).toContain('<ram:ID>urn:cen.eu:en16931:2017</ram:ID>');
		expect(values(invoice, 'DuePayableAmount')).toEqual(['315.00']);
	});

	it('shouldStillIssueAPlainPdf_whenDetailsAreMissing', async () => {
		updateClient(db, clientId, { ...getClient(db, clientId)!, vatId: null });

		const id = await issued();

		expect(getInvoice(db, id)!.status).toBe('issued');
		expect(embedded(issuedPdf(db, id)!)).toBeNull();
		expect(xrechnung(db, getInvoice(db, id)!)).toBeNull();
	});

	it('shouldRefuseWithTheCharacter_whenTheFontCannotPrintIt', async () => {
		const failed = issued({ items: [{ ...SUPPORT, description: 'Release 🚀' }] });

		await expect(failed).rejects.toThrow(UnprintableText);
		await expect(failed).rejects.toThrow('🚀');
	});
});

describe('XRechnung', () => {
	it('shouldCarryTheIssuedInvoice_whenDownloaded', async () => {
		const text = xml(await issued());

		expect(text).toContain('#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0');
		expect(text).toContain('Example &amp; Sons LLC');
		expect(values(text, 'BuyerReference')).toEqual(['04011000-12345-03']);
		expect(values(text, 'LineOne')).toEqual(['100 Example Street', 'Musterstraße 1']);
		expect(values(text, 'LineTwo')).toEqual(['z. Hd. Tom Tester']);
		expect(values(text, 'CompleteNumber')).toEqual(['+1 555 0100']);
		expect(values(text, 'URIID')).toEqual([
			'billing@example.com',
			'billing@example.com',
			'rechnung@example.com'
		]);
		expect(values(text, 'PaymentReference')).toEqual([
			'Kundennummer 10001 - Rechnungsnummer 900001'
		]);
	});

	it('shouldKeepAmountsAndPartiesAsIssued_whenClientAndSenderChangeLater', async () => {
		const id = await issued();
		updateClient(db, clientId, {
			...getClient(db, clientId)!,
			name: 'Renamed GmbH',
			city: 'Anderswo',
			buyerReference: 'BESTELLUNG-7'
		});
		saveIssuer(db, { ...getIssuer(db)!, name: 'Renamed LLC' });

		const text = xml(id);

		expect(text).not.toMatch(/Renamed|Anderswo/);
		// Where to send it is often only known once the client asks for the XRechnung
		expect(values(text, 'BuyerReference')).toEqual(['BESTELLUNG-7']);
	});

	it('shouldUseTheClientNumber_whenTheClientNamedNoReference', async () => {
		updateClient(db, clientId, { ...getClient(db, clientId)!, buyerReference: null });

		expect(values(xml(await issued()), 'BuyerReference')).toEqual(['10001']);
	});

	it('shouldMoveTheSignToTheQuantity_whenAPositionIsADiscount', async () => {
		const discount = { description: 'Rabatt', quantity: 1, unit: 'Pauschale', price: -15 };

		const text = xml(await issued({ items: [SUPPORT, discount] }));

		expect(values(text, 'BilledQuantity')).toEqual(['1.5', '-1']);
		expect(values(text, 'ChargeAmount')).toEqual(['210', '15']);
		expect(values(text, 'LineTotalAmount')).toEqual(['315.00', '-15.00', '300.00']);
	});

	it('shouldLeaveThePeriodOut_whenTheInvoiceHasNone', async () => {
		const text = xml(await issued({ periodFrom: null, periodTo: null }));

		expect(text).not.toContain('BillingSpecifiedPeriod');
	});

	it.each([
		['reverse-charge', 19, 'AE', '0', '0.00', '315.00'],
		['vat', 19, 'S', '19', '59.85', '374.85'],
		['vat', 7, 'S', '7', '22.05', '337.05'],
		['none', 19, 'E', '0', '0.00', '315.00']
	] as const)(
		'shouldStateTheTax_whenItIs %s %d',
		async (tax, vatRate, category, rate, vat, gross) => {
			const text = xml(await issued({ tax, vatRate }));

			expect(values(text, 'CategoryCode')).toEqual([category, category]);
			expect(values(text, 'RateApplicablePercent')).toEqual([rate, rate]);
			expect(values(text, 'TaxTotalAmount')).toEqual([vat]);
			expect(values(text, 'GrandTotalAmount')).toEqual([gross]);
		}
	);

	it.each([
		['00-0000000', 'FC'],
		['12/345/67890', 'FC'],
		['DE 111111111', 'VA']
	])('shouldRegisterTheSendersTaxId %s as %s', async (taxId, scheme) => {
		saveIssuer(db, { ...ISSUER, taxId });

		expect(xml(await issued())).toContain(
			`<ram:ID schemeID="${scheme}">${taxId.replace(' ', '')}</ram:ID>`
		);
	});
});

describe('missing details', () => {
	const labels = (list: { label: string }[]) => list.map((m) => m.label);

	it('shouldNameWhatIsMissing_forEachFormat', () => {
		const bare = {
			...ISSUER,
			street: undefined,
			postcode: undefined,
			city: undefined,
			country: undefined,
			phone: undefined
		};
		const client = { ...getClient(db, clientId)!, vatId: null, email: null };

		expect(labels(missingForZugferd(bare, client, 'reverse-charge'))).toEqual([
			'Straße',
			'PLZ',
			'Ort',
			'Land',
			'USt-IdNr.'
		]);
		expect(missingForZugferd(ISSUER, client, 'vat')).toEqual([]);
		expect(labels(missingForXrechnung(bare, client))).toEqual(['Telefon', 'E-Mail']);
	});
});
