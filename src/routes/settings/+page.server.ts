import { duplicateIban } from '#lib/banks.ts';
import { isCountry } from '#lib/countries.ts';
import { db } from '#lib/server/app.ts';
import { optionalText, text } from '#lib/server/forms.ts';
import {
	getIssuer,
	getNextNumber,
	saveIssuer,
	setNextNumber,
	type Bank
} from '#lib/server/settings.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({
	issuer: getIssuer(db()),
	nextNumber: getNextNumber(db())
});

export const actions: Actions = {
	default: async ({ request }) => {
		const form = await request.formData();
		const name = text(form, 'name');
		const taxId = text(form, 'taxId');
		const country = text(form, 'country');
		const nextNumber = text(form, 'nextNumber');
		if (!name || !taxId) return fail(400, { problem: 'Name und Steuer-ID sind Pflicht.' });
		if (!/^\d+$/.test(nextNumber))
			return fail(400, { problem: 'Die nächste Rechnungsnummer besteht nur aus Ziffern.' });

		// Up to four bank accounts; one without an IBAN is left out
		const bank: Bank[] = [0, 1, 2, 3]
			.map((i) => ({
				label: text(form, `bank${i}.label`),
				holder: text(form, `bank${i}.holder`),
				iban: text(form, `bank${i}.iban`),
				bic: text(form, `bank${i}.bic`),
				bank: text(form, `bank${i}.bank`)
			}))
			.filter((b) => b.iban);
		if (duplicateIban(bank)) return fail(400, { problem: 'Jede IBAN darf nur einmal vorkommen.' });

		saveIssuer(db(), {
			name,
			address: text(form, 'address')
				.split('\n')
				.map((l) => l.trim())
				.filter(Boolean),
			taxIdLabel: text(form, 'taxIdLabel') || 'Steuer-ID',
			taxId,
			email: optionalText(form, 'email') ?? undefined,
			website: optionalText(form, 'website') ?? undefined,
			signature: optionalText(form, 'signature') ?? undefined,
			bank,
			street: optionalText(form, 'street') ?? undefined,
			postcode: optionalText(form, 'postcode') ?? undefined,
			city: optionalText(form, 'city') ?? undefined,
			country: isCountry(country) ? country : undefined,
			phone: optionalText(form, 'phone') ?? undefined
		});
		setNextNumber(db(), nextNumber);
		return { saved: true };
	}
};
