import { today } from '#lib/days.ts';
import { isTax, type Item } from '#lib/invoice.ts';
import { db } from '#lib/server/app.ts';
import { getClient } from '#lib/server/clients.ts';
import { selectionFromForm } from '#lib/banks.ts';
import { footerValues, isFooterField, type FooterSelection } from '#lib/footer.ts';
import { amount, isDay, optionalText, text } from '#lib/server/forms.ts';
import { getIssuer } from '#lib/server/settings.ts';
import {
	cancel,
	deleteDraft,
	dueDate,
	duplicate,
	getInvoice,
	invoiceTime,
	issue,
	markPaid,
	MissingIssuer,
	missingToExport,
	NotADraft,
	timesheetTime,
	updateDraft,
	type DraftInput
} from '#lib/server/invoices.ts';
import { renderPdf, UnprintableText } from '#lib/server/pdf.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const invoice = getInvoice(db(), Number(params.id));
	if (!invoice) error(404, 'Rechnung nicht gefunden');
	const issuer = getIssuer(db());
	return {
		invoice,
		issuer,
		client: getClient(db(), invoice.clientId)!,
		banks: issuer?.bank ?? [],
		missingForXrechnung: missingToExport(db(), invoice),
		footer: footerOptions(),
		time: invoice.status === 'draft' ? invoiceTime(db(), invoice) : [],
		hasTimesheet: timesheetTime(db(), invoice).length > 0,
		due: dueDate(invoice),
		today: today(),
		// Reloads the preview whenever the page data comes back after a change
		version: Date.now()
	};
};

/** The sender's details the footer can show, with the text each one prints */
const footerOptions = () => {
	const issuer = getIssuer(db());
	return issuer ? footerValues(issuer) : {};
};

/**
 * The ticked footer fields; all of them ticked is stored as "all", so a detail filled in
 * later in the settings shows up as well
 */
function parseFooter(form: FormData): FooterSelection {
	const chosen = form.getAll('footer').filter(isFooterField);
	const offered = Object.keys(footerOptions());
	return offered.every((f) => chosen.includes(f as never)) ? null : chosen;
}

function parseItems(raw: string): Item[] | null {
	try {
		const items = JSON.parse(raw) as Item[];
		if (!Array.isArray(items)) return null;
		return items
			.filter((item) => String(item.description ?? '').trim())
			.map((item) => ({
				description: String(item.description).trim(),
				detail: String(item.detail ?? '').trim() || undefined,
				quantity: Number(item.quantity) || 0,
				unit: String(item.unit ?? '').trim(),
				price: Number(item.price) || 0,
				fromTime: item.fromTime === true || undefined
			}));
	} catch {
		return null;
	}
}

function parseDraft(form: FormData): DraftInput | string {
	const date = text(form, 'date');
	const periodFrom = optionalText(form, 'periodFrom');
	const periodTo = optionalText(form, 'periodTo');
	const tax = text(form, 'tax');
	const items = parseItems(text(form, 'items'));
	if (!isDay(date)) return 'Rechnungsdatum fehlt.';
	if (!periodFrom !== !periodTo) return 'Leistungszeitraum: beide Tage angeben oder keinen.';
	if (periodFrom && periodTo && periodFrom > periodTo)
		return 'Der Leistungszeitraum endet vor seinem Beginn.';
	if (!items) return 'Positionen konnten nicht gelesen werden.';
	const banks = selectionFromForm(form, getIssuer(db())?.bank ?? []);
	if (banks?.length === 0) return 'Mindestens eine Bankverbindung auswählen.';
	if (items.some((i) => i.fromTime) && !periodFrom)
		return 'Positionen nach erfassten Stunden brauchen einen Leistungszeitraum.';
	return {
		date,
		periodFrom,
		periodTo,
		title: optionalText(form, 'title'),
		intro: optionalText(form, 'intro'),
		note: optionalText(form, 'note'),
		tax: isTax(tax) ? tax : 'reverse-charge',
		vatRate: amount(form, 'vatRate') ?? 19,
		dueDays: Number(text(form, 'dueDays')) || 14,
		attachTimesheet: form.has('attachTimesheet'),
		banks,
		footer: parseFooter(form),
		items
	};
}

async function save(id: number, request: Request) {
	const draft = parseDraft(await request.formData());
	if (typeof draft === 'string') return fail(400, { problem: draft });
	try {
		updateDraft(db(), id, draft);
	} catch (e) {
		if (e instanceof NotADraft) return fail(409, { problem: 'Nur Entwürfe lassen sich ändern.' });
		throw e;
	}
	return null;
}

export const actions: Actions = {
	save: async ({ params, request }) => (await save(Number(params.id), request)) ?? { saved: true },
	issue: async ({ params, request }) => {
		const id = Number(params.id);
		const failed = await save(id, request);
		if (failed) return failed;
		const invoice = getInvoice(db(), id)!;
		if (!invoice.items.length) return fail(400, { problem: 'Die Rechnung hat keine Positionen.' });
		if (invoice.gross <= 0) return fail(400, { problem: 'Der Gesamtbetrag ist 0 €.' });
		try {
			await issue(db(), id, renderPdf);
		} catch (e) {
			if (e instanceof MissingIssuer)
				return fail(409, { problem: 'Zuerst die Absenderdaten in den Einstellungen eintragen.' });
			if (e instanceof UnprintableText)
				return fail(400, { problem: `Die Schrift der Rechnung hat kein „${e.message}“.` });
			throw e;
		}
		return { issued: true };
	},
	delete: ({ params }) => {
		deleteDraft(db(), Number(params.id));
		redirect(303, '/invoices');
	},
	paid: async ({ params, request }) => {
		const day = text(await request.formData(), 'paidOn');
		markPaid(db(), Number(params.id), isDay(day) ? day : today());
	},
	unpaid: ({ params }) => markPaid(db(), Number(params.id), null),
	cancel: ({ params }) => cancel(db(), Number(params.id)),
	duplicate: ({ params }) => {
		redirect(303, `/invoices/${duplicate(db(), Number(params.id))}`);
	}
};
