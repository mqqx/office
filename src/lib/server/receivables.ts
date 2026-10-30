import { ledger } from './accounting.ts';
import type { Db } from './db.ts';
import { unbilledHours } from './time.ts';

/**
 * What is still owed: invoices sent and not yet paid, the app's own and those booked from
 * before it, gross, as they will arrive; and the hours tracked but not yet billed, at the rate
 * of their day, net. The same figures as the overview's open invoices and unbilled hours (D33).
 */
export function receivables(db: Db) {
	const open = ledger(db).filter((r) => r.kind === 'income' && !r.bookedOn);
	const unbilled = unbilledHours(db);
	const round = (value: number) => Math.round(value * 100) / 100;
	return {
		invoiced: round(open.reduce((sum, r) => sum + r.amount, 0)),
		openInvoices: open.length,
		unbilled: round(unbilled.reduce((sum, u) => sum + (u.value ?? 0), 0)),
		unbilledHours: round(unbilled.reduce((sum, u) => sum + u.hours, 0)),
		/** Hours of clients without a rate, which `unbilled` can't value */
		unpricedHours: round(unbilled.filter((u) => u.value === null).reduce((s, u) => s + u.hours, 0))
	};
}
