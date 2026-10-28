import { ANTHROPIC_API_KEY, GITLAB_TOKEN, GITLAB_URL } from '$app/env/private';
import Anthropic from '@anthropic-ai/sdk';
import { addDays, today } from '#lib/days.ts';
import { db } from '#lib/server/app.ts';
import { listClients } from '#lib/server/clients.ts';
import { isDay } from '#lib/server/forms.ts';
import { describeDrafts } from '#lib/server/describe.ts';
import { gitlabActivity } from '#lib/server/gitlab.ts';
import {
	dismissSuggestion,
	dismissedSuggestions,
	latestDay,
	listTime,
	recentEntries,
	topicsByUse
} from '#lib/server/time.ts';
import { parseRepoRules, suggestEntries, type DaySuggestion } from '#lib/suggest.ts';
import { overlaps } from '#lib/worktime.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** How far back a sync reaches at most, so a long pause doesn't page through months */
const MAX_DAYS = 31;
/** How many earlier entries show the model the style, and how many activities per block it reads */
const EXAMPLES = 80;
const ACTIVITY_LINES = 40;

/**
 * Entries drafted from GitLab activity on every day from the newest one with entries up to
 * today, without those dismissed or already logged. An earlier open day (?from=) starts the
 * range there instead, so a gap before the newest entries can still be filled.
 */
export const GET: RequestHandler = async ({ url }) => {
	if (!GITLAB_TOKEN) error(404, 'Kein GitLab-Token eingerichtet.');
	const to = today();
	const open = url.searchParams.get('from') ?? '';
	const newest = latestDay(db()) ?? to;
	const latest = isDay(open) && open < newest ? open : newest;
	const earliest = addDays(to, 1 - MAX_DAYS);
	const from = latest > to ? to : latest < earliest ? earliest : latest;

	let activities;
	try {
		activities = await gitlabActivity({ from, to }, { url: GITLAB_URL, token: GITLAB_TOKEN });
	} catch (e) {
		error(502, e instanceof Error ? e.message : 'GitLab nicht erreichbar.');
	}

	const clients = listClients(db());
	const rules = clients.flatMap((c) => parseRepoRules(c.id, c.repos));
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

	// Commit titles are English and technical; the model words them like the user's entries
	let notice: string | null = null;
	if (ANTHROPIC_API_KEY && suggestions.length) {
		const name = (id: number) => clients.find((c) => c.id === id)?.name ?? '';
		const drafts = suggestions.map((s) => ({
			id: `${s.day}|${s.key}`,
			client: name(s.clientId),
			topics: topics.filter((t) => t.clientId === s.clientId).map((t) => t.topic),
			activity: [...new Set(s.sources.map((line) => line.replace(/^\d\d:\d\d /, '')))].slice(
				0,
				ACTIVITY_LINES
			)
		}));
		try {
			const described = await describeDrafts(
				drafts,
				recentEntries(db(), EXAMPLES),
				new Anthropic({ apiKey: ANTHROPIC_API_KEY })
			);
			for (const s of suggestions) {
				const words = described.get(`${s.day}|${s.key}`);
				if (!words) continue;
				s.description = words.description;
				s.topic = words.topic ?? s.topic;
			}
		} catch (e) {
			notice = `Texte ohne KI, weil Claude nicht antwortet: ${e instanceof Error ? e.message : e}`;
		}
	}

	return json({
		notice,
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
