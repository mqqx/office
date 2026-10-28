import { GITLAB_TOKEN, GITLAB_URL } from '$app/env/private';
import { addDays, today } from '#lib/days.ts';
import { db } from '#lib/server/app.ts';
import { listClients } from '#lib/server/clients.ts';
import { isDay } from '#lib/server/forms.ts';
import { gitlabActivity } from '#lib/server/gitlab.ts';
import {
	dismissSuggestion,
	dismissedSuggestions,
	latestDay,
	listTime,
	topicsByUse
} from '#lib/server/time.ts';
import { parseRepoRules, suggestEntries, type DaySuggestion } from '#lib/suggest.ts';
import { overlaps } from '#lib/worktime.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** How far back a sync reaches at most, so a long pause doesn't page through months */
const MAX_DAYS = 31;

/**
 * Entries drafted from GitLab activity on every day from the newest one with entries up to
 * today, without those dismissed or already logged
 */
export const GET: RequestHandler = async () => {
	if (!GITLAB_TOKEN) error(404, 'Kein GitLab-Token eingerichtet.');
	const to = today();
	const latest = latestDay(db()) ?? to;
	const earliest = addDays(to, 1 - MAX_DAYS);
	const from = latest > to ? to : latest < earliest ? earliest : latest;

	let activities;
	try {
		activities = await gitlabActivity({ from, to }, { url: GITLAB_URL, token: GITLAB_TOKEN });
	} catch (e) {
		error(502, e instanceof Error ? e.message : 'GitLab nicht erreichbar.');
	}

	const rules = listClients(db()).flatMap((c) => parseRepoRules(c.id, c.repos));
	const topics = topicsByUse(db(), to);
	const dismissed = dismissedSuggestions(db(), from, to);
	const logged = listTime(db(), from, to);
	const unmatched = new Set<string>();
	const suggestions: DaySuggestion[] = [];
	for (const [day, ofDay] of Map.groupBy(activities, (a) => a.day)) {
		const drafted = suggestEntries(ofDay, rules, topics);
		drafted.unmatched.forEach((p) => unmatched.add(p));
		for (const s of drafted.suggestions) {
			if (dismissed.has(`${day}|${s.key}`)) continue;
			const spans = [s, ...logged.filter((e) => e.day === day && e.clientId === s.clientId)];
			if (!overlaps(spans).some(([a]) => a === 0)) suggestions.push({ ...s, day });
		}
	}
	suggestions.sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start));
	return json({
		from,
		to,
		suggestions,
		unmatched: [...unmatched].sort(),
		activities: activities.length
	});
};

/** Turns a suggestion down for good */
export const POST: RequestHandler = async ({ request }) => {
	const { day, key } = (await request.json()) as { day?: unknown; key?: unknown };
	if (typeof day !== 'string' || !isDay(day) || typeof key !== 'string' || !key)
		error(400, 'Tag und Vorschlag fehlen.');
	dismissSuggestion(db(), day, key);
	return new Response(null, { status: 204 });
};
