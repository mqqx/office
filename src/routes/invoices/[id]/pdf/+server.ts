import { db } from '#lib/server/app.ts';
import { draftPdfData, getInvoice, issuedPdf, MissingIssuer } from '#lib/server/invoices.ts';
import { renderPdf } from '#lib/server/pdf.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Issued invoices come back exactly as issued; drafts are set fresh as a preview */
export const GET: RequestHandler = async ({ params, url }) => {
	const invoice = getInvoice(db(), Number(params.id));
	if (!invoice) error(404, 'Rechnung nicht gefunden');

	let pdf: Uint8Array | null;
	if (invoice.status === 'draft') {
		try {
			pdf = await renderPdf(draftPdfData(db(), invoice));
		} catch (e) {
			if (e instanceof MissingIssuer)
				error(409, 'Zuerst die Absenderdaten in den Einstellungen eintragen');
			throw e;
		}
	} else {
		pdf = issuedPdf(db(), invoice.id);
		if (!pdf) error(404, 'Kein PDF gespeichert');
	}

	const name = `Rechnung-${invoice.number ?? `Entwurf-${invoice.id}`}.pdf`;
	return new Response(pdf as BodyInit, {
		headers: {
			'content-type': 'application/pdf',
			'content-disposition': `${url.searchParams.has('download') ? 'attachment' : 'inline'}; filename="${name}"`,
			'cache-control': 'no-store'
		}
	});
};
