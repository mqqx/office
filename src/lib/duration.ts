import { parseAmount } from './money.ts';

/**
 * What a time field means: hours, rounded to quarter hours, and the span when one was given.
 * Accepts "1,5", "1.5", "1:30", "90m", "1h 30m", "2h" or a span like "9-10:30", "09:00–10:30".
 */
export interface Duration {
	hours: number;
	start: string | null;
	end: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const quarter = (minutes: number) => Math.round(minutes / 15) * 15;
const clockText = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

/** Minutes since midnight of "9", "9:30", "9.30", "0930" */
function clock(input: string): number | null {
	const m = /^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(input);
	if (!m) return null;
	const [h, min] = [Number(m[1]), Number(m[2] ?? 0)];
	return h > 24 || min > 59 || h * 60 + min > 1440 ? null : h * 60 + min;
}

export function parseDuration(input: string): Duration | null {
	const s = input
		.trim()
		.replace(/[–—]/g, '-')
		.replace(/\s*-\s*/, '-');
	if (!s) return null;

	const span = /^([\d:.]+)-([\d:.]+)$/.exec(s);
	if (span) {
		const [from, to] = [clock(span[1]), clock(span[2])];
		if (from === null || to === null) return null;
		const start = quarter(from);
		const end = quarter(to);
		// A span past midnight ends on the next day
		const minutes = end > start ? end - start : end + 1440 - start;
		if (minutes <= 0 || minutes > 1440) return null;
		return { hours: minutes / 60, start: clockText(start), end: clockText(end) };
	}

	let hours: number | null = null;
	const hm = /^(\d+):(\d{2})$/.exec(s);
	const units = /^(?:(\d+(?:[.,]\d+)?)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?$/i.exec(s);
	if (hm) hours = Number(hm[1]) + Number(hm[2]) / 60;
	else if (units && (units[1] || units[2]))
		hours = (parseAmount(units[1] ?? '0') ?? 0) + Number(units[2] ?? 0) / 60;
	else hours = parseAmount(s);

	if (hours === null) return null;
	const rounded = quarter(hours * 60) / 60;
	return rounded > 0 && rounded <= 24 ? { hours: rounded, start: null, end: null } : null;
}

/** Hours as hours and minutes, "2h 15m", "45m", "8h": easier to read than 2,25 */
export function formatTime(hours: number): string {
	const minutes = Math.round(hours * 60);
	const [h, m] = [Math.floor(minutes / 60), minutes % 60];
	return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
}

/** A break as the month list and the day editor show it: "Pause · 30 min", "Pause · 1h 15m" */
export function formatBreak(minutes: number): string {
	return `Pause · ${minutes < 60 ? `${minutes} min` : formatTime(minutes / 60)}`;
}

/** How a stored entry reads back in the time field: its span if it has one, else its hours */
export function formatDuration(entry: { hours: number; start: string | null; end: string | null }) {
	return entry.start && entry.end ? `${entry.start}–${entry.end}` : formatTime(entry.hours);
}

/**
 * Rows copied from a spreadsheet (tab-separated lines): a leading "von"/"bis" pair becomes the
 * span, otherwise the first cell that reads as a duration; the last other cell is the activity,
 * and a "Topic: activity" prefix splits off as the topic.
 */
export function parsePastedRows(
	text: string
): { time: string; topic: string; description: string }[] {
	return text
		.split(/\r?\n/)
		.map((line) => line.split('\t').map((cell) => cell.trim()))
		.filter((cells) => cells.some(Boolean))
		.map((cells) => {
			let time = '';
			let rest = cells;
			const [a, b] = cells.map((c) => c.replace(/^(\d{1,2}:\d{2}):\d{2}$/, '$1'));
			if (cells.length >= 2 && /^\d{1,2}:\d{2}/.test(a) && /^\d{1,2}:\d{2}/.test(b)) {
				time = `${a}–${b}`;
				// Skips a computed hours cell right after the span
				rest = cells.slice(parseDuration(cells[2] ?? '') ? 3 : 2);
			} else {
				const at = cells.findIndex((c) => parseDuration(c));
				if (at >= 0) {
					time = cells[at];
					rest = cells.filter((_, i) => i !== at);
				}
			}
			const text = rest.filter(Boolean).at(-1) ?? '';
			const prefix = /^([^:]{1,40}):\s+(.+)$/.exec(text);
			return prefix
				? { time, topic: prefix[1], description: prefix[2] }
				: { time, topic: '', description: text };
		});
}
