import type { DaySuggestion } from '#lib/suggest.ts';

/**
 * The last GitLab sync, kept while moving between days, so suggestions for other days are
 * still there when their day is opened. Only changed in the browser, by the user.
 */
class GitLabSync {
	suggestions = $state<DaySuggestion[] | null>(null);
	unmatched = $state<string[]>([]);
	activities = $state(0);
	from = $state('');
	to = $state('');
	loading = $state(false);
	problem = $state<string | null>(null);
	/** Something that worked only partly, such as texts left as commit titles */
	notice = $state<string | null>(null);

	/** Syncs from the open day on, if it lies before the newest day with entries */
	async load(day: string) {
		this.loading = true;
		this.problem = null;
		try {
			const res = await fetch(`/time/suggestions?from=${day}`, {
				headers: { accept: 'application/json' }
			});
			const body = await res.json().catch(() => null);
			if (!res.ok)
				throw new Error(body?.message ?? `GitLab-Abgleich fehlgeschlagen (${res.status})`);
			({
				suggestions: this.suggestions,
				unmatched: this.unmatched,
				activities: this.activities,
				from: this.from,
				to: this.to,
				notice: this.notice
			} = body);
		} catch (e) {
			this.problem = e instanceof Error ? e.message : String(e);
		} finally {
			this.loading = false;
		}
	}

	/** Taken into the editor: gone from the list, and once saved it counts as logged */
	resolve(s: DaySuggestion) {
		this.suggestions = this.suggestions?.filter((x) => x !== s) ?? null;
	}

	async dismiss(s: DaySuggestion) {
		this.resolve(s);
		await fetch('/time/suggestions', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ day: s.day, key: s.key })
		});
	}
}

export const gitlabSync = new GitLabSync();
