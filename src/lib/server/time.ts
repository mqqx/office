import type { Db } from './db.ts';

export interface TimeEntry {
	id: number;
	clientId: number;
	clientName: string;
	day: string;
	hours: number;
	description: string;
	/** Set once an issued invoice bills the entry; it can no longer change then */
	invoiceId: number | null;
	invoiceNumber: string | null;
}

const SELECT = `SELECT t.id, t.client_id AS clientId, c.name AS clientName, t.day, t.hours,
	t.description, t.invoice_id AS invoiceId, i.number AS invoiceNumber
	FROM time_entry t JOIN client c ON c.id = t.client_id LEFT JOIN invoice i ON i.id = t.invoice_id`;

export function listTime(db: Db, from: string, to: string): TimeEntry[] {
	return db
		.prepare(`${SELECT} WHERE t.day BETWEEN ? AND ? ORDER BY t.day, t.id`)
		.all(from, to) as unknown as TimeEntry[];
}

/** What an invoice of this client and period bills: unbilled hours, or those it already billed */
export function timeForInvoice(
	db: Db,
	clientId: number,
	from: string,
	to: string,
	invoiceId: number
): TimeEntry[] {
	return db
		.prepare(
			`${SELECT} WHERE t.client_id = ? AND t.day BETWEEN ? AND ?
			 AND (t.invoice_id IS NULL OR t.invoice_id = ?) ORDER BY t.day, t.id`
		)
		.all(clientId, from, to, invoiceId) as unknown as TimeEntry[];
}

export function unbilledHours(db: Db): { clientId: number; clientName: string; hours: number }[] {
	return db
		.prepare(
			`SELECT t.client_id AS clientId, c.name AS clientName, sum(t.hours) AS hours
			 FROM time_entry t JOIN client c ON c.id = t.client_id
			 WHERE t.invoice_id IS NULL GROUP BY t.client_id ORDER BY c.name`
		)
		.all() as { clientId: number; clientName: string; hours: number }[];
}

export function addTime(
	db: Db,
	entry: { clientId: number; day: string; hours: number; description: string }
) {
	db.prepare('INSERT INTO time_entry (client_id, day, hours, description) VALUES (?, ?, ?, ?)').run(
		entry.clientId,
		entry.day,
		entry.hours,
		entry.description
	);
}

/** Billed entries stay: the issued invoice's attachment lists them */
export function deleteTime(db: Db, id: number): boolean {
	return (
		db.prepare('DELETE FROM time_entry WHERE id = ? AND invoice_id IS NULL').run(id).changes > 0
	);
}
