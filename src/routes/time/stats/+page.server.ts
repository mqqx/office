import { today } from '#lib/days.ts';
import { db } from '#lib/server/app.ts';
import { listClients } from '#lib/server/clients.ts';
import { statEntries, trackedYears } from '#lib/server/time.ts';
import { summarize } from '#lib/stats.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const requested = url.searchParams.get('year') ?? today().slice(0, 4);
	// "all" covers every year, so a search finds similar entries across the whole history
	const year = requested === 'all' || /^\d{4}$/.test(requested) ? requested : today().slice(0, 4);
	const clientId = Number(url.searchParams.get('client')) || null;
	const query = url.searchParams.get('q') ?? '';
	const [from, to] =
		year === 'all' ? ['0000-01-01', '9999-12-31'] : [`${year}-01-01`, `${year}-12-31`];
	const years = trackedYears(db());
	return {
		year,
		years: years.includes(today().slice(0, 4)) ? years : [today().slice(0, 4), ...years],
		clientId,
		clients: listClients(db(), true),
		stats: summarize(statEntries(db(), from, to, clientId), query)
	};
};
