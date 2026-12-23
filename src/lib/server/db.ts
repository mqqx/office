import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Schema history. Each entry runs once, in order, tracked by `PRAGMA user_version`;
 * never edit a migration that has shipped — append a new one.
 *
 * Days are YYYY-MM-DD, amounts are euros as REAL and always rounded to cents where they
 * are computed (src/lib/money.ts). An invoice is a draft until it is issued: issuing gives
 * it the next number, freezes everything the PDF shows into `snapshot` and keeps the PDF
 * itself, so later edits to the client or the settings never change an issued invoice.
 */
const MIGRATIONS: (string | ((db: DatabaseSync) => void))[] = [
	`
	CREATE TABLE setting (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	);

	CREATE TABLE client (
		id INTEGER PRIMARY KEY,
		number TEXT NOT NULL UNIQUE,
		name TEXT NOT NULL,
		address TEXT NOT NULL,
		vat_id TEXT,
		hourly_rate REAL,
		tax TEXT NOT NULL DEFAULT 'reverse-charge' CHECK (tax IN ('reverse-charge', 'vat', 'none')),
		vat_rate REAL NOT NULL DEFAULT 19,
		due_days INTEGER NOT NULL DEFAULT 14,
		archived INTEGER NOT NULL DEFAULT 0,
		created_at TEXT NOT NULL DEFAULT (datetime('now'))
	);

	CREATE TABLE invoice (
		id INTEGER PRIMARY KEY,
		client_id INTEGER NOT NULL REFERENCES client(id),
		number TEXT UNIQUE,
		status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'paid', 'cancelled')),
		date TEXT NOT NULL,
		period_from TEXT,
		period_to TEXT,
		title TEXT,
		intro TEXT,
		note TEXT,
		tax TEXT NOT NULL CHECK (tax IN ('reverse-charge', 'vat', 'none')),
		vat_rate REAL NOT NULL,
		due_days INTEGER NOT NULL,
		attach_timesheet INTEGER NOT NULL DEFAULT 1,
		items TEXT NOT NULL DEFAULT '[]',
		net REAL NOT NULL DEFAULT 0,
		gross REAL NOT NULL DEFAULT 0,
		snapshot TEXT,
		pdf BLOB,
		issued_at TEXT,
		paid_on TEXT,
		created_at TEXT NOT NULL DEFAULT (datetime('now')),
		CHECK ((status = 'draft') = (number IS NULL))
	);
	CREATE INDEX invoice_client ON invoice(client_id);

	CREATE TABLE time_entry (
		id INTEGER PRIMARY KEY,
		client_id INTEGER NOT NULL REFERENCES client(id),
		day TEXT NOT NULL,
		hours REAL NOT NULL CHECK (hours > 0),
		description TEXT NOT NULL,
		invoice_id INTEGER REFERENCES invoice(id),
		created_at TEXT NOT NULL DEFAULT (datetime('now'))
	);
	CREATE INDEX time_entry_client_day ON time_entry(client_id, day);
	`,
	// Which bank accounts an invoice lists, as a JSON array of IBANs without spaces
	// (src/lib/banks.ts); NULL lists all. A client's choice is the default for its invoices.
	`
	ALTER TABLE client ADD COLUMN banks TEXT;
	ALTER TABLE invoice ADD COLUMN banks TEXT;
	`,
	// A topic or project within the client (free text, suggested from earlier entries) and,
	// optionally, when the work happened as HH:MM; hours stay the billed quantity either way.
	`
	ALTER TABLE time_entry ADD COLUMN topic TEXT;
	ALTER TABLE time_entry ADD COLUMN start_time TEXT;
	ALTER TABLE time_entry ADD COLUMN end_time TEXT;
	CREATE INDEX time_entry_day ON time_entry(day);
	`,
	// Hours billed before the app kept invoices: they count as billed, but no invoice lists them
	`
	ALTER TABLE time_entry ADD COLUMN billed_outside INTEGER NOT NULL DEFAULT 0;
	`,
	// When a client's hourly rate changed and what it was before; the client's own rate is the
	// one since the latest change. Values hours at the rate of their day.
	`
	CREATE TABLE client_rate (
		client_id INTEGER NOT NULL REFERENCES client(id),
		changed_on TEXT NOT NULL,
		rate_before REAL NOT NULL,
		PRIMARY KEY (client_id, changed_on)
	);
	`,
	// Money in and out that the app's own invoices don't cover: invoices sent before the app and
	// expenses. Amounts are signed, income positive; an invoice without booked_on is still open.
	`
	CREATE TABLE booking (
		id INTEGER PRIMARY KEY,
		client_id INTEGER REFERENCES client(id),
		description TEXT NOT NULL,
		amount REAL NOT NULL,
		sent_on TEXT,
		booked_on TEXT,
		period TEXT,
		hours REAL,
		created_at TEXT NOT NULL DEFAULT (datetime('now')),
		CHECK (sent_on IS NOT NULL OR booked_on IS NOT NULL)
	);
	`,
	// Which code-host projects belong to a client, one `path[ = topic]` per line, so its
	// activity can be drafted into entries; and the drafts turned down, so they stay away
	`
	ALTER TABLE client ADD COLUMN repos TEXT NOT NULL DEFAULT '';
	CREATE TABLE dismissed_suggestion (
		day TEXT NOT NULL,
		key TEXT NOT NULL,
		PRIMARY KEY (day, key)
	);
	`,
	// Whether a client's timesheet shows each entry's start and end, not only its hours
	`
	ALTER TABLE client ADD COLUMN timesheet_times INTEGER NOT NULL DEFAULT 0;
	`,
	// Which sender details an invoice's footer shows, as a JSON list; NULL shows them all
	`
	ALTER TABLE invoice ADD COLUMN footer TEXT;
	`,
	// Postcode and town apart from the address lines above them, and where an XRechnung goes:
	// e-invoices want each on its own. An address not ending in a German one stays as it is.
	(db) => {
		db.exec(`
		ALTER TABLE client ADD COLUMN postcode TEXT;
		ALTER TABLE client ADD COLUMN city TEXT;
		ALTER TABLE client ADD COLUMN country TEXT NOT NULL DEFAULT 'DE';
		ALTER TABLE client ADD COLUMN email TEXT;
		ALTER TABLE client ADD COLUMN buyer_reference TEXT;
		`);
		const split = db.prepare('UPDATE client SET address = ?, postcode = ?, city = ? WHERE id = ?');
		const clients = db.prepare('SELECT id, address FROM client').all();
		for (const { id, address } of clients as { id: number; address: string }[]) {
			const parts = /^(.*\S)\s*\n\s*(\d{5}) +(\S.*?)\s*$/s.exec(address);
			if (parts && !parts[3].includes('\n')) split.run(parts[1], parts[2], parts[3], id);
		}
	}
];

export type Db = DatabaseSync;

export function openDb(path: string): Db {
	const db = new DatabaseSync(path);
	db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
	migrateTo(db, MIGRATIONS.length);
	return db;
}

/** Brings the schema up to the given version; tests stop earlier to migrate old data */
export function migrateTo(db: Db, target: number) {
	const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
	for (let version = user_version; version < target; version++) {
		db.exec('BEGIN');
		try {
			const migration = MIGRATIONS[version];
			if (typeof migration === 'string') db.exec(migration);
			else migration(db);
			db.exec(`PRAGMA user_version = ${version + 1}`);
			db.exec('COMMIT');
		} catch (e) {
			db.exec('ROLLBACK');
			throw e;
		}
	}
}

let instance: Db | undefined;

export function getDb(dataDir: string): Db {
	if (!instance) {
		mkdirSync(dataDir, { recursive: true });
		instance = openDb(join(dataDir, 'office.db'));
	}
	return instance;
}
