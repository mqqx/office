import { formatTime } from './duration.ts';

/** One block of work on a day; start and end as HH:MM when it was logged as a span */
export interface Span {
	hours: number;
	start: string | null;
	end: string | null;
}

const minutes = (clock: string) => {
	const [h, m] = clock.split(':').map(Number);
	return h * 60 + m;
};

/** Minutes since the day's midnight; a span past midnight ends on the next day */
function interval(span: Span): [number, number] | null {
	if (!span.start || !span.end) return null;
	const from = minutes(span.start);
	const to = minutes(span.end);
	return [from, to > from ? to : to + 1440];
}

/** In order of time: those with a span by its start, then the others as they were */
export function inOrder<T>(items: T[], spanOf: (item: T) => Span | null): T[] {
	const at = (item: T) => {
		const span = spanOf(item);
		return span && interval(span);
	};
	return items
		.map((item, i) => ({ item, i, at: at(item) }))
		.sort((a, b) => (a.at && b.at ? a.at[0] - b.at[0] : a.at ? -1 : b.at ? 1 : a.i - b.i))
		.map(({ item }) => item);
}

/**
 * The break before each span, in minutes, when at least 15 have passed since every block that
 * started earlier had ended (as the month list counts them, D12); 0 otherwise, also for the
 * day's first span and for blocks without times. `others` count as blocks without getting a
 * break of their own: billed entries, shown apart in the day editor.
 */
export function breaksBefore(spans: (Span | null)[], others: Span[] = []): number[] {
	const all = [...spans, ...others].map((s) => s && interval(s));
	return spans.map((_, i) => {
		const at = all[i];
		if (!at) return 0;
		const ends = all.filter((b, k) => b && k !== i && b[0] < at[0]).map((b) => b![1]);
		const gap = ends.length ? at[0] - Math.max(...ends) : 0;
		return gap >= 15 ? gap : 0;
	});
}

/** Every pair of spans whose times overlap, as indexes into the list */
export function overlaps(spans: Span[]): [number, number][] {
	const pairs: [number, number][] = [];
	const intervals = spans.map(interval);
	intervals.forEach((a, i) =>
		intervals.slice(i + 1).forEach((b, k) => {
			if (a && b && a[0] < b[1] && b[0] < a[1]) pairs.push([i, i + 1 + k]);
		})
	);
	return pairs;
}

const clockOf = (minutes: number) => {
	const m = minutes % 1440;
	return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/**
 * What is left of `loser` once `winner` takes its time (D21): the part before the winner and
 * the part after it, so none, one or two spans. A loser that doesn't overlap stays as it is.
 */
export function giveWay(winner: Span, loser: Span): Span[] {
	const [w, l] = [interval(winner), interval(loser)];
	if (!w || !l || !(w[0] < l[1] && l[0] < w[1])) return [loser];
	const piece = (from: number, to: number): Span => ({
		hours: (to - from) / 60,
		start: clockOf(from),
		end: clockOf(to)
	});
	return [...(l[0] < w[0] ? [piece(l[0], w[0])] : []), ...(l[1] > w[1] ? [piece(w[1], l[1])] : [])];
}

/**
 * What a day breaks of the working-time limits (ArbZG §§ 3, 4): more than 8 hours of work,
 * or too little break — 30 minutes past 6 hours, 45 past 9, counting only gaps of at least
 * 15 minutes. Breaks can only be judged when every block has its times. Overlapping times
 * matter only within one client (D20); blocks across clients may overlap.
 */
export function dayWarnings(spans: (Span & { clientId?: number })[]): string[] {
	const warnings: string[] = [];
	const hours = spans.reduce((sum, s) => sum + s.hours, 0);
	if (hours > 8) warnings.push(`${formatTime(hours)} Arbeitszeit, mehr als 8 h.`);
	if (overlaps(spans).some(([a, b]) => spans[a].clientId === spans[b].clientId))
		warnings.push('Zeiten desselben Kunden überschneiden sich.');

	if (!spans.length || spans.some((s) => !s.start || !s.end)) return warnings;
	const blocks = spans.map((s) => interval(s)!).sort((a, b) => a[0] - b[0]);

	let breakMinutes = 0;
	let end = blocks[0][1];
	for (const [from, to] of blocks.slice(1)) {
		if (from - end >= 15) breakMinutes += from - end;
		end = Math.max(end, to);
	}

	const required = hours > 9 ? 45 : hours > 6 ? 30 : 0;
	if (breakMinutes < required)
		warnings.push(
			`${breakMinutes} min Pause; bei mehr als ${hours > 9 ? 9 : 6} h sind ${required} min nötig.`
		);
	return warnings;
}

export type DayLine<T> =
	| { kind: 'client'; key: string; clientName: string; hours: number }
	| { kind: 'entry'; key: string; entry: T }
	| { kind: 'break'; key: string; minutes: number };

/**
 * A day as it reads in the month list: entries in order of time (those without times last),
 * a client heading whenever the client changes, and a break line for every gap of at least
 * 15 minutes between spans.
 */
export function dayLines<T extends Span & { id: number; clientId: number; clientName: string }>(
	entries: T[]
): DayLine<T>[] {
	const sorted = inOrder(entries, (entry) => entry).map((entry) => ({
		entry,
		at: interval(entry)
	}));
	const lines: DayLine<T>[] = [];
	let heading = null as Extract<DayLine<T>, { kind: 'client' }> | null;
	let end: number | null = null;
	for (const { entry, at } of sorted) {
		if (at && end !== null && at[0] - end >= 15)
			lines.push({ kind: 'break', key: `b${entry.id}`, minutes: at[0] - end });
		if (heading?.clientName !== entry.clientName) {
			heading = { kind: 'client', key: `c${entry.id}`, clientName: entry.clientName, hours: 0 };
			lines.push(heading);
		}
		heading.hours += entry.hours;
		lines.push({ kind: 'entry', key: `e${entry.id}`, entry });
		if (at) end = Math.max(end ?? 0, at[1]);
	}
	return lines;
}
