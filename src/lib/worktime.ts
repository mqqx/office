import { formatHours } from './money.ts';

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

/**
 * What a day breaks of the working-time limits (ArbZG §§ 3, 4): more than 8 hours of work,
 * or too little break — 30 minutes past 6 hours, 45 past 9, counting only gaps of at least
 * 15 minutes. Breaks can only be judged when every block has its times.
 */
export function dayWarnings(spans: Span[]): string[] {
	const warnings: string[] = [];
	const hours = spans.reduce((sum, s) => sum + s.hours, 0);
	if (hours > 8) warnings.push(`${formatHours(hours)} h Arbeitszeit, mehr als 8 h.`);

	if (!spans.length || spans.some((s) => !s.start || !s.end)) return warnings;
	const blocks = spans.map((s) => interval(s)!).sort((a, b) => a[0] - b[0]);

	let breakMinutes = 0;
	let overlap = false;
	let end = blocks[0][1];
	for (const [from, to] of blocks.slice(1)) {
		if (from < end) overlap = true;
		else if (from - end >= 15) breakMinutes += from - end;
		end = Math.max(end, to);
	}
	if (overlap) warnings.push('Zeiten überschneiden sich.');

	const required = hours > 9 ? 45 : hours > 6 ? 30 : 0;
	if (breakMinutes < required)
		warnings.push(
			`${breakMinutes} min Pause; bei mehr als ${hours > 9 ? 9 : 6} h sind ${required} min nötig.`
		);
	return warnings;
}
