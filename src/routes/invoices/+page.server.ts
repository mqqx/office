import { today } from '#lib/days.ts';
import { db } from '#lib/server/app.ts';
import { getClient, listClients } from '#lib/server/clients.ts';
import { text } from '#lib/server/forms.ts';
import { createDraft, dueDate, listInvoices } from '#lib/server/invoices.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	invoices: listInvoices(db()).map((invoice) => ({ ...invoice, due: dueDate(invoice) })),
	clients: listClients(db()),
	today: today()
});

export const actions: Actions = {
	create: async ({ request }) => {
		const client = getClient(db(), Number(text(await request.formData(), 'clientId')));
		if (!client) return fail(400, { problem: 'Kunde wählen.' });
		redirect(303, `/invoices/${createDraft(db(), client)}`);
	}
};
