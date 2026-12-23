import type { Db } from './db.ts';

export interface Bank {
	label: string;
	holder: string;
	iban: string;
	bic: string;
	bank: string;
}

/** Who sends the invoices: the header, footer and payment details of every PDF */
export interface Issuer {
	name: string;
	address: string[];
	taxIdLabel: string;
	taxId: string;
	email?: string;
	website?: string;
	signature?: string;
	bank: Bank[];
	/** The address in parts and a phone number, as e-invoices want them; `address` is what prints */
	street?: string;
	postcode?: string;
	city?: string;
	country?: string;
	phone?: string;
}

function get(db: Db, key: string): string | undefined {
	const row = db.prepare('SELECT value FROM setting WHERE key = ?').get(key) as
		{ value: string } | undefined;
	return row?.value;
}

function set(db: Db, key: string, value: string) {
	db.prepare(
		'INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value'
	).run(key, value);
}

export function getIssuer(db: Db): Issuer | null {
	const value = get(db, 'issuer');
	return value ? (JSON.parse(value) as Issuer) : null;
}

export const saveIssuer = (db: Db, issuer: Issuer) => set(db, 'issuer', JSON.stringify(issuer));

/** The number the next issued invoice gets */
export const getNextNumber = (db: Db) => get(db, 'next_number') ?? '100001';

export function setNextNumber(db: Db, number: string) {
	if (!/^\d+$/.test(number)) throw new Error('Die Rechnungsnummer besteht nur aus Ziffern');
	set(db, 'next_number', number);
}
