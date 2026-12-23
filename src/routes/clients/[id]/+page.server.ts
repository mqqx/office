import { isCountry } from '#lib/countries.ts';
import { isTax } from '#lib/invoice.ts';
import { db } from '#lib/server/app.ts';
import {
	changeRate,
	createClient,
	deleteRateChange,
	getClient,
	listRateChanges,
	suggestClientNumber,
	updateClient,
	type ClientInput
} from '#lib/server/clients.ts';
import { selectionFromForm } from '#lib/banks.ts';
import { amount, isDay, optionalText, text } from '#lib/server/forms.ts';
import { getIssuer } from '#lib/server/settings.ts';
import { markBilledOutside } from '#lib/server/time.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const banks = getIssuer(db())?.bank ?? [];
	if (params.id === 'new')
		return { client: null, suggestedNumber: suggestClientNumber(db()), banks };
	const client = getClient(db(), Number(params.id));
	if (!client) error(404, 'Kunde nicht gefunden');
	return {
		client,
		suggestedNumber: client.number,
		banks,
		rateChanges: listRateChanges(db(), client.id)
	};
};

export const actions: Actions = {
	save: async ({ params, request }) => {
		const form = await request.formData();
		const tax = text(form, 'tax');
		const country = text(form, 'country');
		const input: ClientInput = {
			number: text(form, 'number'),
			name: text(form, 'name'),
			address: text(form, 'address'),
			postcode: optionalText(form, 'postcode'),
			city: optionalText(form, 'city'),
			country: isCountry(country) ? country : 'DE',
			email: optionalText(form, 'email'),
			buyerReference: optionalText(form, 'buyerReference'),
			vatId: optionalText(form, 'vatId'),
			hourlyRate: amount(form, 'hourlyRate'),
			tax: isTax(tax) ? tax : 'reverse-charge',
			vatRate: amount(form, 'vatRate') ?? 19,
			dueDays: Number(text(form, 'dueDays')) || 14,
			banks: selectionFromForm(form, getIssuer(db())?.bank ?? []),
			repos: text(form, 'repos'),
			timesheetTimes: form.has('timesheetTimes')
		};
		if (input.banks?.length === 0)
			return fail(400, { problem: 'Mindestens eine Bankverbindung auswählen.' });
		if (!input.number || !input.name || !input.address || !input.postcode || !input.city)
			return fail(400, { problem: 'Kundennummer, Name, Anschrift, PLZ und Ort sind Pflicht.' });
		try {
			if (params.id === 'new') createClient(db(), input);
			else updateClient(db(), Number(params.id), { ...input, archived: form.has('archived') });
		} catch (e) {
			if (String(e).includes('UNIQUE'))
				return fail(409, { problem: `Kundennummer ${input.number} ist schon vergeben.` });
			throw e;
		}
		redirect(303, '/clients');
	},
	/** For hours billed before the app kept invoices, so no new invoice bills them again */
	billedOutside: async ({ params, request }) => {
		const through = text(await request.formData(), 'through');
		if (!isDay(through)) return fail(400, { billedProblem: 'Bis wann?' });
		return { marked: markBilledOutside(db(), Number(params.id), through), through };
	},
	/** A new hourly rate from a given day; hours before it keep the rate they had */
	changeRate: async ({ params, request }) => {
		const form = await request.formData();
		const changedOn = text(form, 'changedOn');
		const [rate, rateBefore] = [amount(form, 'rate'), amount(form, 'rateBefore')];
		if (!isDay(changedOn) || !rate || rate <= 0 || !rateBefore || rateBefore <= 0)
			return fail(400, { rateProblem: 'Datum, neuer und bisheriger Stundensatz ausfüllen.' });
		changeRate(db(), Number(params.id), { changedOn, rate, rateBefore });
		return { rateChanged: true };
	},
	deleteRate: async ({ params, request }) => {
		deleteRateChange(db(), Number(params.id), text(await request.formData(), 'changedOn'));
	}
};
