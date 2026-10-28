import { GITLAB_TOKEN } from '$app/env/private';
import { addMonths, monthOf, monthPeriod, today } from '#lib/days.ts';
import { parseDuration } from '#lib/duration.ts';
import { db } from '#lib/server/app.ts';
import { listClients } from '#lib/server/clients.ts';
import { isDay, isMonth, text } from '#lib/server/forms.ts';
import { listTime, previousDay, replaceDay, suggestions } from '#lib/server/time.ts';
import { overlaps } from '#lib/worktime.ts';
import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const requestedDay = url.searchParams.get('day') ?? '';
	const requestedMonth = url.searchParams.get('month');
	const day = isDay(requestedDay)
		? requestedDay
		: isMonth(requestedMonth) && !today().startsWith(requestedMonth)
			? `${requestedMonth}-01`
			: today();
	const month = monthOf(day);
	const { from, to } = monthPeriod(month);
	const copyFrom = previousDay(db(), day);
	return {
		day,
		month,
		previous: addMonths(month, -1),
		next: addMonths(month, 1),
		today: today(),
		entries: listTime(db(), from, to),
		copyFrom: copyFrom ? listTime(db(), copyFrom, copyFrom) : [],
		clients: listClients(db()),
		suggestions: suggestions(db()),
		canSuggest: !!GITLAB_TOKEN
	};
};

export const actions: Actions = {
	/** Saves the day editor: its rows become the day's unbilled entries */
	saveDay: async ({ request }) => {
		const form = await request.formData();
		const day = text(form, 'day');
		const all = (key: string) => form.getAll(key).map((v) => String(v).trim());
		const [clientIds, topics, times, descriptions] = [
			'clientId',
			'topic',
			'time',
			'description'
		].map(all);
		const rows = clientIds.map((clientId, i) => ({
			clientId,
			topic: topics[i] ?? '',
			time: times[i] ?? '',
			description: descriptions[i] ?? ''
		}));
		if (!isDay(day)) return fail(400, { problem: 'Kein gültiger Tag.', rows, day });

		const entries = [];
		const lines: number[] = [];
		for (const [i, row] of rows.entries()) {
			// The editor always ends in an empty row
			if (!row.time && !row.description) continue;
			const duration = parseDuration(row.time);
			if (!Number(row.clientId) || !duration || !row.description)
				return fail(400, {
					problem: `Zeile ${i + 1}: Kunde, Zeit und Tätigkeit ausfüllen. Zeit z. B. 1,5 · 1:30 · 9–10:30.`,
					rows,
					day
				});
			entries.push({
				clientId: Number(row.clientId),
				topic: row.topic || null,
				hours: duration.hours,
				start: duration.start,
				end: duration.end,
				description: row.description
			});
			lines.push(i + 1);
		}

		// Overlapping times for one client are always a typo; billed entries of the day count too
		const locked = listTime(db(), day, day).filter((e) => e.invoiceId || e.billedOutside);
		const spans = [...entries, ...locked];
		const clash = overlaps(spans).find(
			([a, b]) => spans[a].clientId === spans[b].clientId && a < entries.length
		);
		if (clash) {
			const [a, b] = clash;
			const other = b < entries.length ? `Zeile ${lines[b]}` : 'einem abgerechneten Eintrag';
			return fail(400, {
				problem: `Zeile ${lines[a]} überschneidet sich mit ${other} desselben Kunden.`,
				rows,
				day
			});
		}
		replaceDay(db(), day, entries);
		return { saved: true, day };
	}
};
