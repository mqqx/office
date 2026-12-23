import type { BankSelection } from '#lib/banks.ts';
import { countryName } from '#lib/countries.ts';
import type { Tax } from '#lib/invoice.ts';
import type { Db } from './db.ts';

export interface Client {
	id: number;
	number: string;
	name: string;
	/** Lines between name and town, one per line */
	address: string;
	/** Null where the address from before these fields could not be split */
	postcode: string | null;
	city: string | null;
	country: string;
	/** Where an XRechnung goes, and what the client files it under, e.g. a Leitweg-ID */
	email: string | null;
	buyerReference: string | null;
	vatId: string | null;
	hourlyRate: number | null;
	tax: Tax;
	vatRate: number;
	dueDays: number;
	/** Bank accounts its invoices list by default */
	banks: BankSelection;
	archived: boolean;
	/** Code-host projects whose activity is drafted into its entries, `path[ = topic]` per line */
	repos: string;
	/** Its timesheet lists each entry's start and end, where tracked */
	timesheetTimes: boolean;
}

type Optional =
	'repos' | 'timesheetTimes' | 'postcode' | 'city' | 'country' | 'email' | 'buyerReference';
export type ClientInput = Omit<Client, 'id' | 'archived' | Optional> &
	Partial<Pick<Client, Optional>>;

const COLUMNS = `id, number, name, address, vat_id AS vatId, hourly_rate AS hourlyRate, tax,
	vat_rate AS vatRate, due_days AS dueDays, banks, archived, repos,
	timesheet_times AS timesheetTimes, postcode, city, country, email,
	buyer_reference AS buyerReference`;

const toClient = (row: Record<string, unknown>) =>
	({
		...row,
		banks: row.banks ? JSON.parse(row.banks as string) : null,
		archived: row.archived === 1,
		timesheetTimes: row.timesheetTimes === 1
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

export const addressLines = (address: string) =>
	address
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);

/** The address below the name as an invoice prints it; the country only abroad */
export const printedAddress = (
	client: Pick<Client, 'address' | 'postcode' | 'city' | 'country'>
): string[] => [
	...addressLines(client.address),
	...(client.city ? [[client.postcode, client.city].filter(Boolean).join(' ')] : []),
	...(client.city && client.country !== 'DE' ? [countryName(client.country)] : [])
];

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
			`INSERT INTO client (number, name, address, vat_id, hourly_rate, tax, vat_rate, due_days, banks,
				repos, timesheet_times, postcode, city, country, email, buyer_reference)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
			input.banks && JSON.stringify(input.banks),
			input.repos ?? '',
			input.timesheetTimes ? 1 : 0,
			input.postcode ?? null,
			input.city ?? null,
			input.country ?? 'DE',
			input.email ?? null,
			input.buyerReference ?? null
		);
	return Number(lastInsertRowid);
}

export function updateClient(db: Db, id: number, input: ClientInput & { archived: boolean }) {
	db.prepare(
		`UPDATE client SET number = ?, name = ?, address = ?, vat_id = ?, hourly_rate = ?, tax = ?,
			vat_rate = ?, due_days = ?, banks = ?, repos = ?, timesheet_times = ?, archived = ?,
			postcode = ?, city = ?, country = ?, email = ?, buyer_reference = ? WHERE id = ?`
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
		input.repos ?? '',
		input.timesheetTimes ? 1 : 0,
		input.archived ? 1 : 0,
		input.postcode ?? null,
		input.city ?? null,
		input.country ?? 'DE',
		input.email ?? null,
		input.buyerReference ?? null,
		id
	);
}

export interface RateChange {
	/** First day of the new rate */
	changedOn: string;
	rateBefore: number;
	/** The rate from that day on: the next change's rate before, or the client's current rate */
	rate: number | null;
}

export function listRateChanges(db: Db, clientId: number): RateChange[] {
	const changes = db
		.prepare(
			`SELECT changed_on AS changedOn, rate_before AS rateBefore FROM client_rate
			 WHERE client_id = ? ORDER BY changed_on`
		)
		.all(clientId) as { changedOn: string; rateBefore: number }[];
	const current = getClient(db, clientId)?.hourlyRate ?? null;
	return changes.map((c, i) => ({ ...c, rate: changes[i + 1]?.rateBefore ?? current }));
}

/**
 * Records that the hourly rate changed on this day. The latest change also becomes the
 * client's rate, which new invoices use; an earlier one only fills in the history.
 */
export function changeRate(
	db: Db,
	clientId: number,
	change: { changedOn: string; rate: number; rateBefore: number }
) {
	db.exec('BEGIN');
	try {
		db.prepare(
			'INSERT OR REPLACE INTO client_rate (client_id, changed_on, rate_before) VALUES (?, ?, ?)'
		).run(clientId, change.changedOn, change.rateBefore);
		const later = db
			.prepare('SELECT 1 FROM client_rate WHERE client_id = ? AND changed_on > ?')
			.get(clientId, change.changedOn);
		if (later) {
			// The rate from this day on is what the next change had as its rate before
			db.prepare(
				`UPDATE client_rate SET rate_before = ? WHERE client_id = ? AND changed_on =
				 (SELECT min(changed_on) FROM client_rate WHERE client_id = ? AND changed_on > ?)`
			).run(change.rate, clientId, clientId, change.changedOn);
		} else {
			db.prepare('UPDATE client SET hourly_rate = ? WHERE id = ?').run(change.rate, clientId);
		}
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

export function deleteRateChange(db: Db, clientId: number, changedOn: string) {
	db.prepare('DELETE FROM client_rate WHERE client_id = ? AND changed_on = ?').run(
		clientId,
		changedOn
	);
}
