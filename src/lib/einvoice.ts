import type { Tax } from './invoice.ts';

/** A detail an e-invoice needs and where it is filled in */
export interface Missing {
	where: 'settings' | 'client';
	label: string;
}

interface Sender {
	street?: string;
	postcode?: string;
	city?: string;
	country?: string;
	phone?: string;
	email?: string;
	bank: unknown[];
}

interface Recipient {
	postcode: string | null;
	city: string | null;
	vatId: string | null;
	email: string | null;
}

const list = (where: Missing['where'], fields: [label: string, value: unknown][]): Missing[] =>
	fields.filter(([, value]) => !value).map(([label]) => ({ where, label }));

/** What keeps an invoice from being a valid ZUGFeRD one; without it, it is issued as a plain PDF */
export const missingForZugferd = (sender: Sender, client: Recipient, tax: Tax): Missing[] => [
	...list('settings', [
		['Straße', sender.street],
		['PLZ', sender.postcode],
		['Ort', sender.city],
		['Land', sender.country],
		['Bankverbindung', sender.bank.length]
	]),
	...list('client', [
		['PLZ', client.postcode],
		['Ort', client.city],
		// EN 16931, BR-AE-02: reverse charge names both sides' tax registration
		['USt-IdNr.', tax !== 'reverse-charge' || client.vatId]
	])
];

/** What XRechnung asks for on top: a contact to call and an electronic address on both sides */
export const missingForXrechnung = (
	sender: Pick<Sender, 'phone' | 'email'>,
	client: Pick<Recipient, 'email'>
): Missing[] => [
	...list('settings', [
		['Telefon', sender.phone],
		['E-Mail', sender.email]
	]),
	...list('client', [['E-Mail', client.email]])
];
