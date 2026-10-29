import { formatMonth, monthOf, monthPeriod } from '../days.ts';
import type { Db } from './db.ts';
import { listInvoices } from './invoices.ts';

/** One line of the books: a booking, or an invoice issued in the app */
export interface LedgerRow {
	key: string;
	source: 'booking' | 'invoice';
	id: number;
	kind: 'income' | 'expense';
	clientId: number | null;
	clientName: string | null;
	description: string;
	/** Signed euros, income positive */
	amount: number;
	/** When the invoice went out; null for expenses */
	sentOn: string | null;
	/** When the money arrived or left; null while an invoice is open */
	bookedOn: string | null;
	/** The month an invoice covers, YYYY-MM */
	period: string | null;
	/** Hours the invoice billed */
	hours: number | null;
	/** Hours tracked for its client in its period; more than billed when a cap applied */
	tracked: number | null;
}

export interface BookingInput {
	clientId: number | null;
	description: string;
	amount: number;
	sentOn: string | null;
	bookedOn: string | null;
	period: string | null;
	hours: number | null;
}

export function addBooking(db: Db, b: BookingInput): number {
	return Number(
		db
			.prepare(
				`INSERT INTO booking (client_id, description, amount, sent_on, booked_on, period, hours)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`
			)
			.run(b.clientId, b.description, b.amount, b.sentOn, b.bookedOn, b.period, b.hours)
			.lastInsertRowid
	);
}

export function setBooked(db: Db, id: number, bookedOn: string | null) {
	db.prepare('UPDATE booking SET booked_on = ? WHERE id = ? AND sent_on IS NOT NULL').run(
		bookedOn,
		id
	);
}

export function deleteBooking(db: Db, id: number) {
	db.prepare('DELETE FROM booking WHERE id = ?').run(id);
}

/** The day a row belongs to a year by: an invoice by when it was sent, an expense by when it was paid */
export const rowDay = (r: LedgerRow) =>
	(r.kind === 'income' ? r.sentOn : r.bookedOn) ?? r.bookedOn ?? r.sentOn!;

/** Everything in the books, oldest first */
export function ledger(db: Db): LedgerRow[] {
	const tracked = new Map(
		(
			db
				.prepare(
					`SELECT client_id AS clientId, substr(day, 1, 7) AS month, sum(hours) AS hours
					 FROM time_entry GROUP BY client_id, month`
				)
				.all() as { clientId: number; month: string; hours: number }[]
		).map((r) => [`${r.clientId}|${r.month}`, r.hours])
	);
	const trackedFor = (clientId: number | null, period: string | null) =>
		clientId && period ? (tracked.get(`${clientId}|${period}`) ?? 0) : null;

	const bookings = (
		db
			.prepare(
				`SELECT b.id, b.client_id AS clientId, c.name AS clientName, b.description, b.amount,
					b.sent_on AS sentOn, b.booked_on AS bookedOn, b.period, b.hours
				 FROM booking b LEFT JOIN client c ON c.id = b.client_id`
			)
			.all() as unknown as Omit<LedgerRow, 'key' | 'source' | 'kind' | 'tracked'>[]
	).map((b): LedgerRow => ({
		...b,
		key: `b${b.id}`,
		source: 'booking',
		kind: b.amount >= 0 ? 'income' : 'expense',
		tracked: b.amount >= 0 ? trackedFor(b.clientId, b.period) : null
	}));

	const billedHours = db.prepare(
		'SELECT coalesce(sum(hours), 0) AS hours FROM time_entry WHERE invoice_id = ?'
	);
	const invoices = listInvoices(db)
		.filter((i) => i.status === 'issued' || i.status === 'paid')
		.map((i): LedgerRow => {
			// A whole-month invoice counts for that month
			const whole =
				i.periodFrom && i.periodTo && monthPeriod(monthOf(i.periodFrom)).to === i.periodTo;
			const period = whole && i.periodFrom?.endsWith('-01') ? monthOf(i.periodFrom!) : null;
			const hours = (billedHours.get(i.id) as { hours: number }).hours;
			return {
				key: `i${i.id}`,
				source: 'invoice',
				id: i.id,
				kind: 'income',
				clientId: i.clientId,
				clientName: i.clientName,
				description: i.title ?? `${i.number} ${period ? formatMonth(period) : ''}`.trim(),
				amount: i.gross,
				sentOn: i.date,
				bookedOn: i.paidOn,
				period,
				hours: hours || null,
				tracked: trackedFor(i.clientId, period)
			};
		});

	return [...bookings, ...invoices].sort((a, b) => rowDay(a).localeCompare(rowDay(b)));
}

/** Income, expenses and hours per year, like the sums beside the old spreadsheet */
export function years(rows: LedgerRow[]) {
	const byYear = new Map<
		string,
		{ year: string; income: number; expenses: number; hours: number; tracked: number }
	>();
	for (const r of rows) {
		const year = rowDay(r).slice(0, 4);
		const y = byYear.get(year) ?? { year, income: 0, expenses: 0, hours: 0, tracked: 0 };
		if (r.kind === 'income') y.income += r.amount;
		else y.expenses += r.amount;
		y.hours += r.hours ?? 0;
		y.tracked += r.tracked ?? 0;
		byYear.set(year, y);
	}
	return [...byYear.values()].sort((a, b) => b.year.localeCompare(a.year));
}

/**
 * What a year billed and received month by month, up to `through` (YYYY-MM): an invoice is
 * billed in the month it was sent and received in the month its money arrived.
 */
export function months(rows: LedgerRow[], year: string, through: string) {
	const income = rows.filter((r) => r.kind === 'income');
	const result = [];
	for (let m = 1; m <= 12; m++) {
		const month = `${year}-${String(m).padStart(2, '0')}`;
		if (month > through) break;
		result.push({
			month,
			billed: income
				.filter((r) => r.sentOn?.startsWith(month))
				.reduce((sum, r) => sum + r.amount, 0),
			received: income
				.filter((r) => r.bookedOn?.startsWith(month))
				.reduce((sum, r) => sum + r.amount, 0)
		});
	}
	return result;
}

/** What each year before `before` (YYYY) billed and received, newest first, counted like `months` */
export function pastYears(rows: LedgerRow[], before: string) {
	const byYear = new Map<string, { year: string; billed: number; received: number }>();
	const year = (y: string) =>
		byYear.get(y) ?? byYear.set(y, { year: y, billed: 0, received: 0 }).get(y)!;
	for (const r of rows) {
		if (r.kind !== 'income') continue;
		if (r.sentOn && r.sentOn.slice(0, 4) < before) year(r.sentOn.slice(0, 4)).billed += r.amount;
		if (r.bookedOn && r.bookedOn.slice(0, 4) < before)
			year(r.bookedOn.slice(0, 4)).received += r.amount;
	}
	return [...byYear.values()].sort((a, b) => b.year.localeCompare(a.year));
}
