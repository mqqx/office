import { db } from '#lib/server/app.ts';
import { getInvoice, xrechnung } from '#lib/server/invoices.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) => {
	const invoice = getInvoice(db(), Number(params.id));
	const xml = invoice && xrechnung(db(), invoice);
	if (!xml) error(404, 'Keine XRechnung zu dieser Rechnung');
	return new Response(xml, {
		headers: {
			'content-type': 'application/xml; charset=utf-8',
			'content-disposition': `attachment; filename="XRechnung-${invoice.number}.xml"`,
			'cache-control': 'no-store'
		}
	});
};
