import { GITLAB_TOKEN, GITLAB_URL } from '$app/env/private';
import { db } from '#lib/server/app.ts';
import { listClients } from '#lib/server/clients.ts';
import { isDay } from '#lib/server/forms.ts';
import { gitlabActivity } from '#lib/server/gitlab.ts';
import {
	dismissSuggestion,
	dismissedSuggestions,
	listTime,
	topicsByUse
} from '#lib/server/time.ts';
import { parseRepoRules, suggestEntries } from '#lib/suggest.ts';
import { overlaps } from '#lib/worktime.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Entries drafted from the day's GitLab activity, without those dismissed or already logged */
export const GET: RequestHandler = async ({ url }) => {
	const day = url.searchParams.get('day') ?? '';
	if (!isDay(day)) error(400, 'Kein gültiger Tag.');
	if (!GITLAB_TOKEN) error(404, 'Kein GitLab-Token eingerichtet.');

	const rules = listClients(db()).flatMap((c) => parseRepoRules(c.id, c.repos));
	let activities;
	try {
		activities = await gitlabActivity(day, { url: GITLAB_URL, token: GITLAB_TOKEN });
	} catch (e) {
		error(502, e instanceof Error ? e.message : 'GitLab nicht erreichbar.');
	}
	const { suggestions, unmatched } = suggestEntries(activities, rules, topicsByUse(db(), day));

	const dismissed = dismissedSuggestions(db(), day);
	const logged = listTime(db(), day, day);
	const open = suggestions.filter((s) => {
		if (dismissed.has(s.key)) return false;
		const spans = [s, ...logged.filter((e) => e.clientId === s.clientId)];
		return !overlaps(spans).some(([a]) => a === 0);
	});
	return json({ suggestions: open, unmatched, activities: activities.length });
};

/** Turns a suggestion down for good */
export const POST: RequestHandler = async ({ request }) => {
	const { day, key } = (await request.json()) as { day?: unknown; key?: unknown };
	if (typeof day !== 'string' || !isDay(day) || typeof key !== 'string' || !key)
		error(400, 'Tag und Vorschlag fehlen.');
	dismissSuggestion(db(), day, key);
	return new Response(null, { status: 204 });
};
