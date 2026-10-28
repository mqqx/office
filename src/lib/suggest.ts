/** One thing done on a code host: a push, a merge request opened, merged or reviewed, a comment */
export interface Activity {
	/** Local time HH:MM */
	at: string;
	/** Project path with its groups, e.g. group/subgroup/project */
	project: string;
	/** Commit or merge request title */
	title: string;
}

/** A client's claim on a project path, and the topic its hours get */
export interface RepoRule {
	clientId: number;
	prefix: string;
	topic: string | null;
}

export interface Suggestion {
	/** Stable per client and start, so a dismissed suggestion stays dismissed */
	key: string;
	clientId: number;
	topic: string | null;
	start: string;
	end: string;
	hours: number;
	description: string;
	/** What it was made from, one line per activity */
	sources: string[];
}

/** How far a block reaches around its activity, in minutes */
export const TIMING = {
	/** A push marks the end of a piece of work, not its start */
	lead: 30,
	tail: 15
};

/** A client's rules, one per line: `group/project` or `group/project = Topic` */
export function parseRepoRules(clientId: number, text: string): RepoRule[] {
	return text
		.split('\n')
		.map((line) => line.split('='))
		.map(([prefix, topic]) => ({
			clientId,
			prefix: prefix.trim().replace(/\/+$/, ''),
			topic: topic?.trim() || null
		}))
		.filter((rule) => rule.prefix);
}

/** The most specific rule for a project: a rule covers its path and everything below it */
export function ruleFor(project: string, rules: RepoRule[]): RepoRule | null {
	const path = project.toLowerCase();
	return rules
		.filter((r) => {
			const prefix = r.prefix.toLowerCase();
			return path === prefix || path.startsWith(`${prefix}/`);
		})
		.reduce<RepoRule | null>(
			(best, r) => (!best || r.prefix.length > best.prefix.length ? r : best),
			null
		);
}

/** Day YYYY-MM-DD and time HH:MM of an instant in a time zone */
export function localTime(iso: string, timeZone: string): { day: string; at: string } {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('en-CA', {
			timeZone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			hourCycle: 'h23'
		})
			.formatToParts(new Date(iso))
			.map((p) => [p.type, p.value])
	);
	return { day: `${parts.year}-${parts.month}-${parts.day}`, at: `${parts.hour}:${parts.minute}` };
}

const DEPENDENCY = /^(\w+\(deps\)|update (dependency|.* docker tag))/i;

/**
 * A title as a short line: no conventional-commit type, no release wrapper. Merge commits
 * say nothing of their own and become null.
 */
export function shortTitle(title: string): string | null {
	const line = title.split('\n')[0].trim();
	if (!line || /^Merge (branch|remote-tracking branch|request)\b/i.test(line)) return null;
	const subject = line
		.replace(/^release:\s*/i, '')
		.replace(/^\w+(\([^)]*\))?!?:\s*/, '')
		.trim();
	return subject ? subject[0].toUpperCase() + subject.slice(1) : null;
}

/** How many titles a description names before it only counts the rest */
const NAMED = 4;

/**
 * The titles of a block as one line: each once, also when the code host cut one short, at
 * most a few; dependency updates collapse into a count
 */
function describe(titles: string[]): string {
	const lines: { text: string; cut: boolean }[] = [];
	let dependencies = 0;
	for (const title of titles) {
		if (DEPENDENCY.test(title.replace(/^release:\s*/i, ''))) {
			dependencies++;
			continue;
		}
		const short = shortTitle(title);
		if (!short) continue;
		const text = short.replace(/\s*(\.\.\.|…)$/, '');
		const line = { text, cut: text !== short };
		const known = lines.findIndex(
			(l) =>
				l.text.toLowerCase().startsWith(text.toLowerCase()) ||
				text.toLowerCase().startsWith(l.text.toLowerCase())
		);
		if (known < 0) lines.push(line);
		else if (text.length > lines[known].text.length) lines[known] = line;
	}
	const parts = lines.slice(0, NAMED).map((l) => (l.cut ? `${l.text} …` : l.text));
	if (lines.length > NAMED) parts.push(`${lines.length - NAMED} weitere`);
	if (dependencies) parts.push(`Dependency-Updates (${dependencies})`);
	return parts.join('; ');
}

const minutes = (clock: string) => {
	const [h, m] = clock.split(':').map(Number);
	return h * 60 + m;
};
const clock = (m: number) =>
	`${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Blocks of work drafted from a day's activity: per client, each activity reaches a bit
 * before and after itself on quarter hours, and activity whose reach touches makes one
 * block, so blocks are only apart where a break shows. The topic is the one most of the
 * block's activity has.
 */
export function suggestEntries(
	activities: Activity[],
	rules: RepoRule[],
	timing = TIMING
): { suggestions: Suggestion[]; unmatched: string[] } {
	const unmatched = new Set<string>();
	const byClient = new Map<number, { activity: Activity; rule: RepoRule }[]>();
	for (const activity of [...activities].sort((a, b) => minutes(a.at) - minutes(b.at))) {
		const rule = ruleFor(activity.project, rules);
		if (!rule) unmatched.add(activity.project);
		else byClient.set(rule.clientId, [...(byClient.get(rule.clientId) ?? []), { activity, rule }]);
	}

	const suggestions: Suggestion[] = [];
	for (const [clientId, list] of byClient) {
		const from = (item: (typeof list)[number]) =>
			Math.max(Math.floor((minutes(item.activity.at) - timing.lead) / 15) * 15, 0);
		const to = (item: (typeof list)[number]) =>
			Math.ceil((minutes(item.activity.at) + timing.tail) / 15) * 15;
		const blocks: (typeof list)[] = [];
		for (const item of list) {
			const block = blocks.at(-1);
			if (block && from(item) <= to(block.at(-1)!)) block.push(item);
			else blocks.push([item]);
		}
		for (const block of blocks) {
			const start = from(block[0]);
			const end = to(block.at(-1)!);
			const topics = new Map<string | null, number>();
			for (const { rule } of block) topics.set(rule.topic, (topics.get(rule.topic) ?? 0) + 1);
			const topic = [...topics].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
			suggestions.push({
				key: `${clientId}@${clock(start)}`,
				clientId,
				topic,
				start: clock(start),
				end: clock(end),
				hours: (end - start) / 60,
				description: describe(block.map((b) => b.activity.title)),
				sources: block.map(
					({ activity: a }) => `${a.at} ${a.project.split('/').at(-1)}: ${a.title}`
				)
			});
		}
	}
	suggestions.sort((a, b) => minutes(a.start) - minutes(b.start));
	return { suggestions, unmatched: [...unmatched].sort() };
}
