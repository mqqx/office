import { cents } from './money.ts';

export type Tax = 'reverse-charge' | 'vat' | 'none';
export const TAXES: Tax[] = ['reverse-charge', 'vat', 'none'];
export const TAX_LABELS: Record<Tax, string> = {
	'reverse-charge': 'Reverse Charge (§ 13b UStG)',
	vat: 'Mit Umsatzsteuer',
	none: 'Ohne Umsatzsteuer'
};

export type Status = 'draft' | 'issued' | 'paid' | 'cancelled';
export const STATUS_LABELS: Record<Status, string> = {
	draft: 'Entwurf',
	issued: 'Offen',
	paid: 'Bezahlt',
	cancelled: 'Storniert'
};

export interface Item {
	description: string;
	/** Second, smaller line under the description */
	detail?: string;
	/** Ignored when fromTime: then the hours tracked in the period count */
	quantity: number;
	unit: string;
	price: number;
	/** Bills the client's tracked hours of the invoice period */
	fromTime?: boolean;
}

export const isTax = (value: unknown): value is Tax => TAXES.includes(value as Tax);

/** Quantities as they end up on the invoice, with tracked hours filled in. */
export function resolveItems(items: Item[], trackedHours: number): Item[] {
	return items.map((item) => (item.fromTime ? { ...item, quantity: trackedHours } : item));
}

export function totals(items: Item[], tax: Tax, vatRate: number) {
	const net = cents(items.reduce((sum, item) => sum + cents(item.quantity * item.price), 0));
	const vat = tax === 'vat' ? cents((net * vatRate) / 100) : 0;
	return { net, vat, gross: cents(net + vat) };
}

/**
 * Counts an instalment on: "Monat 3 von 24" becomes "Monat 4 von 24". Stops at the last
 * one, so a duplicated final instalment stays recognisable as such.
 */
export function nextInstalment(text: string): string {
	return text.replace(/(\d+)(\s+von\s+)(\d+)/g, (match, n, sep, total) =>
		Number(n) < Number(total) ? `${Number(n) + 1}${sep}${total}` : match
	);
}

/** Keeps leading zeros and width: "900041" -> "900042", "0099" -> "0100" */
export function nextNumber(number: string): string {
	const next = String(BigInt(number) + 1n);
	return next.padStart(number.length, '0');
}
