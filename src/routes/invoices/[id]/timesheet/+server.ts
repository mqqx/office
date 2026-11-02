import { parseFooterParam } from '#lib/footer.ts';
import { db } from '#lib/server/app.ts';
import {
	getInvoice,
	MissingIssuer,
	timesheetPdfData,
	timesheetTime
} from '#lib/server/invoices.ts';
import { renderPdf } from '#lib/server/pdf.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/**
 * The hours the invoice bills, as a PDF of their own; billed hours are locked, so it stays the same.
 * `?footer=` picks the footer and `?times=1|0` whether start and end are listed, for this
 * download only, also once the invoice is issued (D35).
 */
export const GET: RequestHandler = async ({ params, url }) => {
	const invoice = getInvoice(db(), Number(params.id));
	if (!invoice) error(404, 'Rechnung nicht gefunden');
	if (!timesheetTime(db(), invoice).length) error(404, 'Keine abgerechneten Stunden');

	let pdf: Uint8Array;
	try {
		const footer = parseFooterParam(url.searchParams.get('footer')) ?? invoice.footer;
		const times = url.searchParams.get('times');
		pdf = await renderPdf(
			timesheetPdfData(db(), { ...invoice, footer }, times === null ? undefined : times === '1')
		);
	} catch (e) {
		if (e instanceof MissingIssuer)
			error(409, 'Zuerst die Absenderdaten in den Einstellungen eintragen');
		throw e;
	}

	const name = `Stundennachweis-${invoice.number ?? `Entwurf-${invoice.id}`}.pdf`;
	return new Response(pdf as BodyInit, {
		headers: {
			'content-type': 'application/pdf',
			'content-disposition': `${url.searchParams.has('download') ? 'attachment' : 'inline'}; filename="${name}"`,
			'cache-control': 'no-store'
		}
	});
};
