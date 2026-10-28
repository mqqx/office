import { addDays } from '../days.ts';
import { localTime, type Activity } from '../suggest.ts';

/** Days and times of the activity are the ones the hours are tracked in */
export const TIME_ZONE = 'Europe/Berlin';

interface GitLabEvent {
	action_name: string;
	project_id: number;
	created_at: string;
	target_title: string | null;
	push_data?: { commit_title: string | null } | null;
}

type Fetch = typeof fetch;

const paths = new Map<number, string>();

/**
 * The token owner's activity on the days from `from` to `to`: pushes with their last commit's
 * title, merge requests opened, merged, approved or commented on. Read only; projects are
 * named by their path.
 */
export async function gitlabActivity(
	{ from, to }: { from: string; to: string },
	{ url, token, fetch: get = fetch }: { url: string; token: string; fetch?: Fetch }
): Promise<(Activity & { day: string })[]> {
	const api = async <T>(path: string): Promise<T> => {
		const res = await get(`${url.replace(/\/+$/, '')}/api/v4/${path}`, {
			headers: { 'PRIVATE-TOKEN': token }
		});
		if (!res.ok) throw new Error(`GitLab antwortet ${res.status} auf ${path.split('?')[0]}`);
		return res.json() as Promise<T>;
	};

	// after and before are exclusive and in UTC, so a day either side catches the local days
	const events: GitLabEvent[] = [];
	for (let page = 1; page <= 50; page++) {
		const batch = await api<GitLabEvent[]>(
			`events?after=${addDays(from, -2)}&before=${addDays(to, 2)}&per_page=100&page=${page}`
		);
		events.push(...batch);
		if (batch.length < 100) break;
	}

	const activities: (Activity & { day: string })[] = [];
	for (const event of events) {
		const when = localTime(event.created_at, TIME_ZONE);
		const title = event.push_data ? event.push_data.commit_title : event.target_title;
		if (when.day < from || when.day > to || !title || event.action_name === 'deleted') continue;
		if (!paths.has(event.project_id)) {
			const project = await api<{ path_with_namespace: string }>(
				`projects/${event.project_id}?simple=true`
			).catch(() => null);
			paths.set(event.project_id, project?.path_with_namespace ?? String(event.project_id));
		}
		activities.push({ day: when.day, at: when.at, project: paths.get(event.project_id)!, title });
	}
	return activities;
}
