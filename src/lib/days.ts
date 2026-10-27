/** Calendar days as YYYY-MM-DD, computed in UTC so no time zone shifts a day. */

const pad = (n: number) => String(n).padStart(2, '0');

export const toDay = (d: Date) =>
	`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const parseDay = (day: string) => new Date(`${day}T00:00:00Z`);
export const today = () => toDay(new Date());

export function addDays(day: string, days: number): string {
	const d = parseDay(day);
	d.setUTCDate(d.getUTCDate() + days);
	return toDay(d);
}

/** First and last day of a month given as YYYY-MM */
export function monthPeriod(month: string): { from: string; to: string } {
	const [y, m] = month.split('-').map(Number);
	return { from: `${y}-${pad(m)}-01`, to: toDay(new Date(Date.UTC(y, m, 0))) };
}

export const monthOf = (day: string) => day.slice(0, 7);

export function addMonths(month: string, months: number): string {
	const [y, m] = month.split('-').map(Number);
	const d = new Date(Date.UTC(y, m - 1 + months, 1));
	return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

/**
 * The period after this one: a whole month becomes the next whole month, anything else
 * moves forward by its own length.
 */
export function nextPeriod(period: { from: string; to: string }): { from: string; to: string } {
	const whole = monthPeriod(monthOf(period.from));
	if (period.from === whole.from && period.to === whole.to) {
		return monthPeriod(addMonths(monthOf(period.from), 1));
	}
	const length = (parseDay(period.to).getTime() - parseDay(period.from).getTime()) / 86_400_000 + 1;
	return { from: addDays(period.from, length), to: addDays(period.to, length) };
}

/** ISO 8601 week: weeks start on Monday, and week 1 holds the year's first Thursday */
export function isoWeek(day: string): { year: number; week: number; monday: string } {
	const weekday = (parseDay(day).getUTCDay() + 6) % 7;
	const thursday = parseDay(addDays(day, 3 - weekday));
	const year = thursday.getUTCFullYear();
	const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 / 7) + 1;
	return { year, week, monday: addDays(day, -weekday) };
}

const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const formatWeekday = (day: string) => WEEKDAYS[parseDay(day).getUTCDay()];

export const formatDay = (day: string) => {
	const [y, m, d] = day.split('-');
	return `${d}.${m}.${y}`;
};

const MONTHS = [
	'Januar',
	'Februar',
	'März',
	'April',
	'Mai',
	'Juni',
	'Juli',
	'August',
	'September',
	'Oktober',
	'November',
	'Dezember'
];

export const formatMonth = (month: string) => {
	const [y, m] = month.split('-').map(Number);
	return `${MONTHS[m - 1]} ${y}`;
};
