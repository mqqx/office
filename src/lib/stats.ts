import { addDays, isoWeek, monthOf, monthPeriod } from './days.ts';
import { cents } from './money.ts';

/** One time entry as the statistics see it; `rate` is the client's hourly rate, if it has one */
export interface StatEntry {
	day: string;
	hours: number;
	clientId: number;
	clientName: string;
	topic: string | null;
	description: string;
	rate: number | null;
}

export interface StatRow {
	key: string;
	days: number;
	hours: number;
	/** Hours × hourly rate, for clients that have one */
	value: number;
	/** Hours of the entries the search matches */
	hitHours: number;
}

/** Every word of the query occurs in the client, the topic or the activity, ignoring case */
export function matches(entry: StatEntry, query: string): boolean {
	const words = query.toLocaleLowerCase('de').split(/\s+/).filter(Boolean);
	if (!words.length) return false;
	const text = `${entry.clientName} ${entry.topic ?? ''} ${entry.description}`.toLocaleLowerCase(
		'de'
	);
	return words.every((word) => text.includes(word));
}

class Bucket {
	days = new Set<string>();
	hours = 0;
	value = 0;
	hitHours = 0;

	add(entry: StatEntry, hit: boolean) {
		this.days.add(entry.day);
		this.hours += entry.hours;
		this.value += entry.hours * (entry.rate ?? 0);
		if (hit) this.hitHours += entry.hours;
	}

	row(key: string): StatRow {
		return {
			key,
			days: this.days.size,
			hours: this.hours,
			value: cents(this.value),
			hitHours: this.hitHours
		};
	}
}

function group<T>(
	entries: StatEntry[],
	hits: Set<StatEntry>,
	keyOf: (e: StatEntry) => string,
	extra: (e: StatEntry) => T
) {
	const buckets = new Map<string, { bucket: Bucket; extra: T }>();
	for (const e of entries) {
		const key = keyOf(e);
		let b = buckets.get(key);
		if (!b) buckets.set(key, (b = { bucket: new Bucket(), extra: extra(e) }));
		b.bucket.add(e, hits.has(e));
	}
	return [...buckets].map(([key, { bucket, extra }]) => ({ ...bucket.row(key), ...extra }));
}

/**
 * What the old AVG sheet worked out: average hours per worked day and per five-day week,
 * hours by ISO week, month and client/topic, and how much of it a search term accounts for.
 */
export function summarize(entries: StatEntry[], query = '') {
	const q = query.trim();
	const hits = new Set(q ? entries.filter((e) => matches(e, q)) : []);
	const total = new Bucket();
	for (const e of entries) total.add(e, hits.has(e));
	const all = total.row('');
	const perDay = all.days ? all.hours / all.days : 0;

	return {
		...all,
		perDay,
		perWeek: perDay * 5,
		query: q,
		months: group(
			entries,
			hits,
			(e) => monthOf(e.day),
			() => ({})
		),
		weeks: group(
			entries,
			hits,
			(e) => {
				const { year, week } = isoWeek(e.day);
				return `${year}-W${String(week).padStart(2, '0')}`;
			},
			(e) => {
				const { monday } = isoWeek(e.day);
				return { from: monday, to: addDays(monday, 6) };
			}
		),
		groups: group(
			entries,
			hits,
			(e) => `${e.clientId}\t${e.topic ?? ''}`,
			(e) => ({ clientName: e.clientName, topic: e.topic })
		).sort((a, b) => b.hours - a.hours),
		hits: [...hits].reverse()
	};
}

/** Hours per ISO week of a month, every week that touches it, counting only its own days */
export function weekTotals(
	month: string,
	entries: { day: string; hours: number }[]
): { week: number; hours: number }[] {
	const { from, to } = monthPeriod(month);
	const weeks = new Map<number, number>();
	for (let day = from; day <= to; day = addDays(day, 1)) weeks.set(isoWeek(day).week, 0);
	for (const e of entries) {
		const { week } = isoWeek(e.day);
		if (weeks.has(week)) weeks.set(week, weeks.get(week)! + e.hours);
	}
	return [...weeks].map(([week, hours]) => ({ week, hours }));
}
