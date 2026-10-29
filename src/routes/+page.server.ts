import { monthOf, today } from '#lib/days.ts';
import { ledger, months, pastYears } from '#lib/server/accounting.ts';
import { db } from '#lib/server/app.ts';
import { dueDate, listInvoices } from '#lib/server/invoices.ts';
import { unbilledHours } from '#lib/server/time.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const invoices = listInvoices(db());
	const rows = ledger(db());
	const year = today().slice(0, 4);
	// The books count invoices sent before the app as well as its own (D11)
	const byMonth = months(rows, year, monthOf(today()));
	return {
		today: today(),
		year,
		open: invoices
			.filter((i) => i.status === 'issued')
			.map((i) => ({ ...i, due: dueDate(i) }))
			.sort((a, b) => a.due.localeCompare(b.due)),
		openBookings: rows.filter((r) => r.source === 'booking' && r.kind === 'income' && !r.bookedOn),
		drafts: invoices.filter((i) => i.status === 'draft'),
		unbilled: unbilledHours(db()),
		months: byMonth,
		billed: byMonth.reduce((sum, m) => sum + m.billed, 0),
		received: byMonth.reduce((sum, m) => sum + m.received, 0),
		pastYears: pastYears(rows, year)
	};
};
