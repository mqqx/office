import { totals, type Item, type Tax } from '#lib/invoice.ts';
import { cents } from '#lib/money.ts';
import type { Bank } from './settings.ts';

/**
 * An issued invoice in the terms of EN 16931, written as CII: the XML inside a ZUGFeRD PDF and,
 * with a contact and electronic addresses on top, an XRechnung.
 */
export interface EInvoice {
	number: string;
	date: string;
	dueDate: string;
	period: { from: string; to: string } | null;
	note: string | null;
	tax: Tax;
	vatRate: number;
	reference: string;
	items: Item[];
	seller: Party & { taxId: string };
	buyer: Party & { number: string; vatId: string | null };
	banks: Bank[];
}

interface Party {
	name: string;
	/** Everything above the town; the last line is the street */
	address: string[];
	postcode: string;
	city: string;
	country: string;
}

/** Whom an XRechnung goes to and whom to ask about it */
export interface Delivery {
	contact: { name: string; phone: string; email: string };
	buyerEmail: string;
	buyerReference: string;
}

const EN_16931 = 'urn:cen.eu:en16931:2017';
const XRECHNUNG = `${EN_16931}#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0`;
const PEPPOL_BILLING = 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0';

/** UN/ECE Recommendation 20 codes; any other unit counts as "one" (C62) */
const UNIT_CODES: Record<string, string> = {
	'Std.': 'HUR',
	Stunde: 'HUR',
	Stunden: 'HUR',
	Tag: 'DAY',
	Tage: 'DAY',
	Monat: 'MON',
	Monate: 'MON',
	Jahr: 'ANN',
	Pauschale: 'LS',
	Stück: 'H87',
	'Stk.': 'H87',
	km: 'KMT'
};

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
// Control characters are not allowed in XML at all, not even escaped
const escape = (text: string) =>
	text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, (c) => ESCAPES[c]);

type Child = string | null | false;
const element = (name: string, children: Child[], attributes = '') => {
	const content = children.filter(Boolean).join('');
	return content && `<${name}${attributes}>${content}</${name}>`;
};
const ram = (name: string, ...children: Child[]) => element(`ram:${name}`, children);
const text = (name: string, value: string | null | undefined, attributes = '') =>
	value ? element(`ram:${name}`, [escape(value)], attributes) : '';
const day = (name: string, value: string) =>
	ram(name, `<udt:DateTimeString format="102">${value.replaceAll('-', '')}</udt:DateTimeString>`);
const amount = (value: number) => value.toFixed(2);
const decimal = (value: number) => String(Number(value.toFixed(6)));

const isVatId = (id: string) => /^[A-Z]{2}[0-9A-Z+*]{2,13}$/.test(id);

function party(
	{ name, address, postcode, city, country }: Party,
	{
		id,
		taxId,
		contact,
		email
	}: { id?: string; taxId?: string | null; contact?: Delivery['contact']; email?: string }
) {
	const [street, second, ...more] = [address.at(-1)!, ...address.slice(0, -1)];
	const tax = taxId?.replace(/\s/g, '');
	return [
		text('ID', id),
		text('Name', name),
		contact &&
			ram(
				'DefinedTradeContact',
				text('PersonName', contact.name),
				ram('TelephoneUniversalCommunication', text('CompleteNumber', contact.phone)),
				ram('EmailURIUniversalCommunication', text('URIID', contact.email))
			),
		ram(
			'PostalTradeAddress',
			text('PostcodeCode', postcode),
			text('LineOne', street),
			text('LineTwo', second),
			text('LineThree', more.join(', ')),
			text('CityName', city),
			text('CountryID', country)
		),
		email ? ram('URIUniversalCommunication', text('URIID', email, ' schemeID="EM"')) : null,
		tax
			? ram(
					'SpecifiedTaxRegistration',
					text('ID', tax, ` schemeID="${isVatId(tax) ? 'VA' : 'FC'}"`)
				)
			: null
	].map((child) => child || null);
}

function taxOf({ tax, vatRate, note }: EInvoice) {
	if (tax === 'reverse-charge')
		return {
			category: 'AE',
			rate: 0,
			reason: 'Steuerschuldnerschaft des Leistungsempfängers',
			code: 'VATEX-EU-AE'
		};
	if (tax === 'none')
		return { category: 'E', rate: 0, reason: note ?? 'Ohne Umsatzsteuer', code: null };
	return { category: vatRate > 0 ? 'S' : 'Z', rate: vatRate, reason: null, code: null };
}

function lineItem(item: Item, index: number, tax: ReturnType<typeof taxOf>) {
	// EN 16931, BR-27: a price is never negative, so a discount counts a negative quantity
	const sign = item.price < 0 ? -1 : 1;
	return ram(
		'IncludedSupplyChainTradeLineItem',
		ram('AssociatedDocumentLineDocument', text('LineID', String(index + 1))),
		ram('SpecifiedTradeProduct', text('Name', item.description), text('Description', item.detail)),
		ram(
			'SpecifiedLineTradeAgreement',
			ram('NetPriceProductTradePrice', text('ChargeAmount', decimal(item.price * sign)))
		),
		ram(
			'SpecifiedLineTradeDelivery',
			text(
				'BilledQuantity',
				decimal(item.quantity * sign),
				` unitCode="${UNIT_CODES[item.unit] ?? 'C62'}"`
			)
		),
		ram(
			'SpecifiedLineTradeSettlement',
			ram(
				'ApplicableTradeTax',
				text('TypeCode', 'VAT'),
				text('CategoryCode', tax.category),
				text('RateApplicablePercent', decimal(tax.rate))
			),
			ram(
				'SpecifiedTradeSettlementLineMonetarySummation',
				text('LineTotalAmount', amount(cents(item.quantity * item.price)))
			)
		)
	);
}

const paymentMeans = (bank: Bank) =>
	ram(
		'SpecifiedTradeSettlementPaymentMeans',
		// UNTDID 4461: SEPA credit transfer
		text('TypeCode', '58'),
		ram(
			'PayeePartyCreditorFinancialAccount',
			text('IBANID', bank.iban.replace(/\s/g, '')),
			text('AccountName', bank.holder)
		),
		ram('PayeeSpecifiedCreditorFinancialInstitution', text('BICID', bank.bic))
	);

/** The invoice as CII XML: an XRechnung with `delivery`, otherwise what a ZUGFeRD PDF embeds */
export function toCii(invoice: EInvoice, delivery?: Delivery): string {
	const { seller, buyer, period } = invoice;
	const tax = taxOf(invoice);
	const { net, vat, gross } = totals(invoice.items, invoice.tax, invoice.vatRate);
	const context = element('rsm:ExchangedDocumentContext', [
		delivery
			? ram('BusinessProcessSpecifiedDocumentContextParameter', text('ID', PEPPOL_BILLING))
			: null,
		ram('GuidelineSpecifiedDocumentContextParameter', text('ID', delivery ? XRECHNUNG : EN_16931))
	]);
	const document = element('rsm:ExchangedDocument', [
		text('ID', invoice.number),
		text('TypeCode', '380'),
		day('IssueDateTime', invoice.date),
		ram('IncludedNote', text('Content', invoice.note))
	]);
	const transaction = element('rsm:SupplyChainTradeTransaction', [
		...invoice.items.map((item, i) => lineItem(item, i, tax)),
		ram(
			'ApplicableHeaderTradeAgreement',
			text('BuyerReference', delivery?.buyerReference),
			ram(
				'SellerTradeParty',
				...party(seller, {
					// BR-CO-26: a sender without a VAT ID needs another identifier
					id: isVatId(seller.taxId.replace(/\s/g, '')) ? undefined : seller.taxId,
					taxId: seller.taxId,
					contact: delivery?.contact,
					email: delivery?.contact.email
				})
			),
			ram(
				'BuyerTradeParty',
				...party(buyer, { id: buyer.number, taxId: buyer.vatId, email: delivery?.buyerEmail })
			)
		),
		'<ram:ApplicableHeaderTradeDelivery/>',
		ram(
			'ApplicableHeaderTradeSettlement',
			text('PaymentReference', invoice.reference),
			text('InvoiceCurrencyCode', 'EUR'),
			...invoice.banks.map(paymentMeans),
			ram(
				'ApplicableTradeTax',
				text('CalculatedAmount', amount(vat)),
				text('TypeCode', 'VAT'),
				text('ExemptionReason', tax.reason),
				text('BasisAmount', amount(net)),
				text('CategoryCode', tax.category),
				text('ExemptionReasonCode', tax.code),
				text('RateApplicablePercent', decimal(tax.rate))
			),
			period &&
				ram(
					'BillingSpecifiedPeriod',
					day('StartDateTime', period.from),
					day('EndDateTime', period.to)
				),
			ram('SpecifiedTradePaymentTerms', day('DueDateDateTime', invoice.dueDate)),
			ram(
				'SpecifiedTradeSettlementHeaderMonetarySummation',
				text('LineTotalAmount', amount(net)),
				text('TaxBasisTotalAmount', amount(net)),
				text('TaxTotalAmount', amount(vat), ' currencyID="EUR"'),
				text('GrandTotalAmount', amount(gross)),
				text('DuePayableAmount', amount(gross))
			)
		)
	]);
	return (
		'<?xml version="1.0" encoding="UTF-8"?>\n' +
		element(
			'rsm:CrossIndustryInvoice',
			[context, document, transaction],
			' xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"' +
				' xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"' +
				' xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"'
		)
	);
}
