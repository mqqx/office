import { describe, expect, it } from 'vitest';
import { gitlabActivity } from './gitlab.ts';

const event = (created_at: string, action_name: string, title: string | null, push = false) => ({
	action_name,
	project_id: 42,
	created_at,
	target_title: push ? null : title,
	push_data: push ? { commit_title: title } : null
});

describe('gitlabActivity', () => {
	it('shouldKeepTheLocalDaysActivity_whenEventsReachBeyondTheRange', async () => {
		const asked: string[] = [];
		const fake = (async (url: string, init: RequestInit) => {
			asked.push(url);
			expect((init.headers as Record<string, string>)['PRIVATE-TOKEN']).toBe('dummy-token');
			const body = url.includes('/projects/42')
				? { path_with_namespace: 'acme/backend/api' }
				: [
						event('2026-10-12T21:30:00Z', 'pushed to', 'feat: late the evening before', true),
						event('2026-10-12T22:30:00Z', 'pushed to', 'feat: just past midnight', true),
						event('2026-10-13T08:00:00Z', 'accepted', 'fix: merged request'),
						event('2026-10-14T21:00:00Z', 'pushed to', 'feat: on the last day', true),
						event('2026-10-14T22:30:00Z', 'pushed to', 'feat: after the range', true),
						event('2026-10-13T08:00:00Z', 'deleted', 'branch'),
						event('2026-10-13T09:00:00Z', 'pushed new', null, true)
					];
			return new Response(JSON.stringify(body));
		}) as typeof fetch;

		const activities = await gitlabActivity(
			{ from: '2026-10-13', to: '2026-10-14' },
			{
				url: 'https://git.example.com/',
				token: 'dummy-token',
				fetch: fake
			}
		);

		expect(activities).toEqual([
			{
				day: '2026-10-13',
				at: '00:30',
				project: 'acme/backend/api',
				title: 'feat: just past midnight'
			},
			{ day: '2026-10-13', at: '10:00', project: 'acme/backend/api', title: 'fix: merged request' },
			{
				day: '2026-10-14',
				at: '23:00',
				project: 'acme/backend/api',
				title: 'feat: on the last day'
			}
		]);
		expect(asked[0]).toBe(
			'https://git.example.com/api/v4/events?after=2026-10-11&before=2026-10-16&per_page=100&page=1'
		);
	});

	it('shouldFail_whenGitLabRejectsTheToken', async () => {
		const fake = (async () => new Response('{}', { status: 401 })) as unknown as typeof fetch;

		await expect(
			gitlabActivity(
				{ from: '2026-10-13', to: '2026-10-13' },
				{ url: 'https://git.example.com', token: 'x', fetch: fake }
			)
		).rejects.toThrow('GitLab antwortet 401 auf events');
	});
});
