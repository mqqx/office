import { formatMonth, today } from '#lib/days.ts';
import {
	addBooking,
	deleteBooking,
	ledger,
	rowDay,
	setBooked,
	years
} from '#lib/server/accounting.ts';
import { db } from '#lib/server/app.ts';
import { listClients } from '#lib/server/clients.ts';
import { amount, isDay, isMonth, optionalText, text } from '#lib/server/forms.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const requested = url.searchParams.get('year') ?? today().slice(0, 4);
	const rows = ledger(db());
	const all = years(rows);
	const year = requested === 'all' || all.some((y) => y.year === requested) ? requested : 'all';
	return {
		year,
		years: all,
		rows: year === 'all' ? rows : rows.filter((r) => rowDay(r).startsWith(year)),
		// Open invoices matter whatever year is shown
		open: rows.filter((r) => r.kind === 'income' && !r.bookedOn),
		clients: listClients(db(), true),
		today: today()
	};
};

export const actions: Actions = {
	add: async ({ request }) => {
		const form = await request.formData();
		const kind = text(form, 'kind');
		const clientId = Number(text(form, 'clientId')) || null;
		const value = amount(form, 'amount');
		const period = text(form, 'period');
		const sentOn = text(form, 'sentOn');
		const bookedOn = text(form, 'bookedOn');
		const income = kind === 'income';
		const client = listClients(db(), true).find((c) => c.id === clientId);
		// An invoice reads like the old spreadsheet's lines unless described: "Muster Oktober 2026"
		const description =
			optionalText(form, 'description') ??
			(income && client && isMonth(period)
				? `${client.name.split(' ')[0]} ${formatMonth(period)}`
				: '');
		if (
			!value ||
			value <= 0 ||
			(income ? !isDay(sentOn) : !isDay(bookedOn)) ||
			(bookedOn && !isDay(bookedOn)) ||
			(period && !isMonth(period)) ||
			description === ''
		)
			return fail(400, {
				problem: income
					? 'Betrag und Rechnungsdatum ausfüllen; ohne Beschreibung braucht es Kunde und Monat.'
					: 'Betrag, Datum und Beschreibung ausfüllen.'
			});
		addBooking(db(), {
			clientId: income ? clientId : null,
			description,
			amount: income ? value : -value,
			sentOn: income ? sentOn : null,
			bookedOn: bookedOn || null,
			period: income && period ? period : null,
			hours: income ? amount(form, 'hours') : null
		});
		return { added: true };
	},
	booked: async ({ request }) => {
		const form = await request.formData();
		const day = text(form, 'bookedOn');
		if (!isDay(day)) return fail(400, { problem: 'Wann ist das Geld eingegangen?' });
		setBooked(db(), Number(text(form, 'id')), day);
	},
	delete: async ({ request }) => {
		deleteBooking(db(), Number(text(await request.formData(), 'id')));
	}
};
