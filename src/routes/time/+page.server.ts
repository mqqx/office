import { addMonths, monthOf, monthPeriod, today } from '#lib/days.ts';
import { db } from '#lib/server/app.ts';
import { listClients } from '#lib/server/clients.ts';
import { amount, isDay, isMonth, text } from '#lib/server/forms.ts';
import { addTime, deleteTime, listTime } from '#lib/server/time.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const requested = url.searchParams.get('month');
	const month = isMonth(requested) ? requested : monthOf(today());
	const { from, to } = monthPeriod(month);
	return {
		month,
		previous: addMonths(month, -1),
		next: addMonths(month, 1),
		today: today(),
		entries: listTime(db(), from, to),
		clients: listClients(db())
	};
};

export const actions: Actions = {
	add: async ({ request }) => {
		const form = await request.formData();
		const clientId = Number(text(form, 'clientId'));
		const day = text(form, 'day');
		const hours = amount(form, 'hours');
		const description = text(form, 'description');
		if (!clientId || !isDay(day) || !hours || hours <= 0 || !description)
			return fail(400, { problem: 'Kunde, Tag, Stunden und Tätigkeit ausfüllen.', clientId, day });
		addTime(db(), { clientId, day, hours, description });
		// Keeps client and day for the next entry, which is usually the same
		return { added: true, clientId, day };
	},
	delete: async ({ request }) => {
		const form = await request.formData();
		if (!deleteTime(db(), Number(text(form, 'id'))))
			return fail(409, { problem: 'Abgerechnete Zeiten bleiben stehen.' });
	}
};
