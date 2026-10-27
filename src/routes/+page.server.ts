import { today } from '#lib/days.ts';
import { db } from '#lib/server/app.ts';
import { dueDate, listInvoices } from '#lib/server/invoices.ts';
import { unbilledHours } from '#lib/server/time.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const invoices = listInvoices(db());
	const year = today().slice(0, 4);
	const billed = invoices.filter(
		(i) => (i.status === 'issued' || i.status === 'paid') && i.date.startsWith(year)
	);
	return {
		today: today(),
		year,
		open: invoices
			.filter((i) => i.status === 'issued')
			.map((i) => ({ ...i, due: dueDate(i) }))
			.sort((a, b) => a.due.localeCompare(b.due)),
		drafts: invoices.filter((i) => i.status === 'draft'),
		unbilled: unbilledHours(db()),
		billedNet: billed.reduce((sum, i) => sum + i.net, 0),
		paidGross: billed.filter((i) => i.status === 'paid').reduce((sum, i) => sum + i.gross, 0)
	};
};
