import { monthOf, monthPeriod, parseDay } from '#lib/days.ts';
import type { Db } from './db.ts';
import { dueDate, listInvoices } from './invoices.ts';
import { receivables } from './receivables.ts';
import { statEntries } from './time.ts';

const DAY = 86_400_000;
const round = (value: number) => Math.round(value * 100) / 100;

/** What me shows of office (D38): what is owed, what is overdue and this month's hours */
export function dashboard(db: Db, today: string) {
	const owed = receivables(db);
	const month = monthOf(today);
	const { from, to } = monthPeriod(month);
	const entries = statEntries(db, from, to, null);
	const hours = entries.reduce((sum, e) => sum + e.hours, 0);
	const daysWorked = new Set(entries.map((e) => e.day)).size;
	return {
		unpaid: { amount: owed.invoiced, invoices: owed.openInvoices },
		overdue: listInvoices(db)
			.filter((i) => i.status === 'issued' && dueDate(i) < today)
			.map((i) => ({
				id: i.id,
				number: i.number,
				amount: i.gross,
				days: Math.round((parseDay(today).getTime() - parseDay(dueDate(i)).getTime()) / DAY)
			}))
			.sort((a, b) => b.days - a.days),
		unbilled: { amount: owed.unbilled, hours: owed.unbilledHours },
		month: { month, hours: round(hours), perDay: daysWorked ? round(hours / daysWorked) : 0 }
	};
}
