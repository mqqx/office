import type { StatEntry } from '../stats.ts';
import type { Db } from './db.ts';

export interface TimeEntry {
	id: number;
	clientId: number;
	clientName: string;
	day: string;
	hours: number;
	/** Project or subject within the client, e.g. "Intern" */
	topic: string | null;
	/** HH:MM, only when the entry was logged as a span */
	start: string | null;
	end: string | null;
	description: string;
	/** Set once an issued invoice bills the entry; it can no longer change then */
	invoiceId: number | null;
	invoiceNumber: string | null;
	/** Billed outside the app, e.g. before it existed; locked like a billed entry */
	billedOutside: boolean;
}

export interface TimeInput {
	clientId: number;
	day: string;
	hours: number;
	description: string;
	topic?: string | null;
	start?: string | null;
	end?: string | null;
}

const SELECT = `SELECT t.id, t.client_id AS clientId, c.name AS clientName, t.day, t.hours, t.topic,
	t.start_time AS start, t.end_time AS end, t.description, t.invoice_id AS invoiceId,
	i.number AS invoiceNumber, t.billed_outside AS billedOutside
	FROM time_entry t JOIN client c ON c.id = t.client_id LEFT JOIN invoice i ON i.id = t.invoice_id`;

/** A time entry's hourly rate on its day (D8), for queries over `time_entry t JOIN client c` */
const RATE = `coalesce(
	(SELECT r.rate_before FROM client_rate r WHERE r.client_id = t.client_id
	 AND r.changed_on > t.day ORDER BY r.changed_on LIMIT 1),
	c.hourly_rate
)`;

const entry = (row: Record<string, unknown>) =>
	({ ...row, billedOutside: row.billedOutside === 1 }) as unknown as TimeEntry;

export function listTime(db: Db, from: string, to: string): TimeEntry[] {
	return db
		.prepare(`${SELECT} WHERE t.day BETWEEN ? AND ? ORDER BY t.day, t.id`)
		.all(from, to)
		.map(entry);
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
			 AND ((t.invoice_id IS NULL AND t.billed_outside = 0) OR t.invoice_id = ?)
			 ORDER BY t.day, t.id`
		)
		.all(clientId, from, to, invoiceId)
		.map(entry);
}

/** Unbilled hours per client and what they are worth at the rate of their day; null without a rate */
export function unbilledHours(
	db: Db
): { clientId: number; clientName: string; hours: number; value: number | null }[] {
	return db
		.prepare(
			`SELECT t.client_id AS clientId, c.name AS clientName, sum(t.hours) AS hours,
				round(sum(t.hours * ${RATE}), 2) AS value
			 FROM time_entry t JOIN client c ON c.id = t.client_id
			 WHERE t.invoice_id IS NULL AND t.billed_outside = 0 GROUP BY t.client_id ORDER BY c.name`
		)
		.all() as { clientId: number; clientName: string; hours: number; value: number | null }[];
}

export function addTime(db: Db, entry: TimeInput) {
	db.prepare(
		`INSERT INTO time_entry (client_id, day, hours, description, topic, start_time, end_time)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`
	).run(
		entry.clientId,
		entry.day,
		entry.hours,
		entry.description,
		entry.topic || null,
		entry.start ?? null,
		entry.end ?? null
	);
}

/**
 * Makes a day's unbilled entries exactly these, in this order. Billed entries stay as they
 * are: the issued invoice's attachment lists them, or they were billed outside the app.
 */
export function replaceDay(db: Db, day: string, entries: Omit<TimeInput, 'day'>[]) {
	db.exec('BEGIN');
	try {
		db.prepare(
			'DELETE FROM time_entry WHERE day = ? AND invoice_id IS NULL AND billed_outside = 0'
		).run(day);
		for (const entry of entries) addTime(db, { ...entry, day });
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

/** Marks a client's unbilled hours up to and including this day as billed outside the app */
export function markBilledOutside(db: Db, clientId: number, through: string): number {
	return Number(
		db
			.prepare(
				`UPDATE time_entry SET billed_outside = 1
				 WHERE client_id = ? AND day <= ? AND invoice_id IS NULL AND billed_outside = 0`
			)
			.run(clientId, through).changes
	);
}

/** The latest day with entries before this one, to copy from */
export function previousDay(db: Db, day: string): string | null {
	const row = db.prepare('SELECT max(day) AS day FROM time_entry WHERE day < ?').get(day) as {
		day: string | null;
	};
	return row.day;
}

/** What the entry form suggests: earlier topics per client and activities, most recent first */
export function suggestions(db: Db) {
	const topics = db
		.prepare(
			`SELECT client_id AS clientId, topic FROM time_entry WHERE topic IS NOT NULL
			 GROUP BY client_id, topic ORDER BY max(day) DESC`
		)
		.all() as { clientId: number; topic: string }[];
	const descriptions = db
		.prepare(
			`SELECT description FROM time_entry GROUP BY description ORDER BY max(day) DESC LIMIT 500`
		)
		.all() as { description: string }[];
	const last = db
		.prepare('SELECT client_id AS clientId FROM time_entry ORDER BY day DESC, id DESC LIMIT 1')
		.get() as { clientId: number } | undefined;
	return {
		topics,
		descriptions: descriptions.map((d) => d.description),
		lastClientId: last?.clientId ?? null
	};
}

/** Every client's topics, most hours in the last 90 days first, for drafting entries */
export function topicsByUse(db: Db, day: string): { clientId: number; topic: string }[] {
	return db
		.prepare(
			`SELECT client_id AS clientId, topic FROM time_entry WHERE topic IS NOT NULL
			 GROUP BY client_id, topic
			 ORDER BY sum(CASE WHEN day > date(?, '-90 days') THEN hours ELSE 0 END) DESC, max(day) DESC`
		)
		.all(day) as { clientId: number; topic: string }[];
}

/** Entries for the statistics, valued at the client's hourly rate on their day */
export function statEntries(
	db: Db,
	from: string,
	to: string,
	clientId: number | null
): StatEntry[] {
	return db
		.prepare(
			`SELECT t.day, t.hours, t.client_id AS clientId, c.name AS clientName, t.topic,
				t.description, ${RATE} AS rate
			 FROM time_entry t JOIN client c ON c.id = t.client_id
			 WHERE t.day BETWEEN ? AND ? AND (? IS NULL OR t.client_id = ?) ORDER BY t.day, t.id`
		)
		.all(from, to, clientId, clientId) as unknown as StatEntry[];
}

export function trackedYears(db: Db): string[] {
	return (
		db
			.prepare('SELECT DISTINCT substr(day, 1, 4) AS year FROM time_entry ORDER BY year DESC')
			.all() as { year: string }[]
	).map((r) => r.year);
}

/** Suggestions turned down on the days from `from` to `to`, as day|key */
export function dismissedSuggestions(db: Db, from: string, to: string): Set<string> {
	const rows = db
		.prepare('SELECT day, key FROM dismissed_suggestion WHERE day BETWEEN ? AND ?')
		.all(from, to);
	return new Set(rows.map((r) => `${r.day}|${r.key}`));
}

/** The newest day with an entry */
export function latestDay(db: Db): string | null {
	const row = db.prepare('SELECT max(day) AS day FROM time_entry').get() as { day: string | null };
	return row.day;
}

export function dismissSuggestion(db: Db, day: string, key: string) {
	db.prepare('INSERT OR IGNORE INTO dismissed_suggestion (day, key) VALUES (?, ?)').run(day, key);
}

/** The latest entries as written, newest first, as examples of style and topics */
export function recentEntries(
	db: Db,
	limit: number
): { client: string; topic: string | null; description: string }[] {
	return db
		.prepare(
			`SELECT c.name AS client, t.topic, t.description FROM time_entry t
			 JOIN client c ON c.id = t.client_id
			 ORDER BY t.day DESC, t.start_time DESC, t.id DESC LIMIT ?`
		)
		.all(limit) as { client: string; topic: string | null; description: string }[];
}
