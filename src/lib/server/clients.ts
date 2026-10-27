import type { BankSelection } from '#lib/banks.ts';
import type { Tax } from '#lib/invoice.ts';
import type { Db } from './db.ts';

export interface Client {
	id: number;
	number: string;
	name: string;
	/** Lines below the name, one per line */
	address: string;
	vatId: string | null;
	hourlyRate: number | null;
	tax: Tax;
	vatRate: number;
	dueDays: number;
	/** Bank accounts its invoices list by default */
	banks: BankSelection;
	archived: boolean;
}

export type ClientInput = Omit<Client, 'id' | 'archived'>;

const COLUMNS = `id, number, name, address, vat_id AS vatId, hourly_rate AS hourlyRate, tax,
	vat_rate AS vatRate, due_days AS dueDays, banks, archived`;

const toClient = (row: Record<string, unknown>) =>
	({
		...row,
		banks: row.banks ? JSON.parse(row.banks as string) : null,
		archived: row.archived === 1
	}) as unknown as Client;

export function listClients(db: Db, includeArchived = false): Client[] {
	return db
		.prepare(
			`SELECT ${COLUMNS} FROM client ${includeArchived ? '' : 'WHERE archived = 0'} ORDER BY archived, name`
		)
		.all()
		.map(toClient);
}

export function getClient(db: Db, id: number): Client | null {
	const row = db.prepare(`SELECT ${COLUMNS} FROM client WHERE id = ?`).get(id);
	return row ? toClient(row) : null;
}

/** One more than the highest numeric client number, so new clients continue the series */
export function suggestClientNumber(db: Db): string {
	const { max } = db
		.prepare("SELECT max(CAST(number AS INTEGER)) AS max FROM client WHERE number GLOB '[0-9]*'")
		.get() as { max: number | null };
	return String(max ? max + 1 : 10001);
}

export function createClient(db: Db, input: ClientInput): number {
	const { lastInsertRowid } = db
		.prepare(
			`INSERT INTO client (number, name, address, vat_id, hourly_rate, tax, vat_rate, due_days, banks)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(
			input.number,
			input.name,
			input.address,
			input.vatId,
			input.hourlyRate,
			input.tax,
			input.vatRate,
			input.dueDays,
			input.banks && JSON.stringify(input.banks)
		);
	return Number(lastInsertRowid);
}

export function updateClient(db: Db, id: number, input: ClientInput & { archived: boolean }) {
	db.prepare(
		`UPDATE client SET number = ?, name = ?, address = ?, vat_id = ?, hourly_rate = ?, tax = ?,
			vat_rate = ?, due_days = ?, banks = ?, archived = ? WHERE id = ?`
	).run(
		input.number,
		input.name,
		input.address,
		input.vatId,
		input.hourlyRate,
		input.tax,
		input.vatRate,
		input.dueDays,
		input.banks && JSON.stringify(input.banks),
		input.archived ? 1 : 0,
		id
	);
}
