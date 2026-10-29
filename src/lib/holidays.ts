import { addDays, toDay } from './days.ts';

/** A day off; `regional` ones hold in Bavaria only, some of them not even everywhere there */
export interface Holiday {
	name: string;
	regional: boolean;
}

/** Easter Sunday of the Gregorian calendar (anonymous Gregorian algorithm) */
export function easter(year: number): string {
	const a = year % 19;
	const b = Math.floor(year / 100);
	const c = year % 100;
	const d = Math.floor(b / 4);
	const e = b % 4;
	const f = Math.floor((b + 8) / 25);
	const g = Math.floor((b - f + 1) / 3);
	const h = (19 * a + b - d - g + 15) % 30;
	const i = Math.floor(c / 4);
	const k = c % 4;
	const l = (32 + 2 * e + 2 * i - h - k) % 7;
	const m = Math.floor((a + 11 * h + 22 * l) / 451);
	const month = Math.floor((h + l - 7 * m + 114) / 31);
	const day = ((h + l - 7 * m + 114) % 31) + 1;
	return toDay(new Date(Date.UTC(year, month - 1, day)));
}

/**
 * The year's days off by date: the nationwide holidays, Bavaria's as regional ones, and
 * Christmas Eve and New Year's Eve, which aren't holidays but nobody works on either
 */
export function holidays(year: number): Map<string, Holiday> {
	const sunday = easter(year);
	const fixed = (md: string) => `${year}-${md}`;
	const days: [string, string, boolean][] = [
		[fixed('01-01'), 'Neujahr', false],
		[fixed('01-06'), 'Heilige Drei Könige', true],
		[addDays(sunday, -2), 'Karfreitag', false],
		[addDays(sunday, 1), 'Ostermontag', false],
		[fixed('05-01'), 'Tag der Arbeit', false],
		[addDays(sunday, 39), 'Christi Himmelfahrt', false],
		[addDays(sunday, 50), 'Pfingstmontag', false],
		[addDays(sunday, 60), 'Fronleichnam', true],
		[fixed('08-15'), 'Mariä Himmelfahrt', true],
		[fixed('10-03'), 'Tag der Deutschen Einheit', false],
		[fixed('11-01'), 'Allerheiligen', true],
		[fixed('12-24'), 'Heiligabend', false],
		[fixed('12-25'), '1. Weihnachtstag', false],
		[fixed('12-26'), '2. Weihnachtstag', false],
		[fixed('12-31'), 'Silvester', false]
	];
	return new Map(days.map(([day, name, regional]) => [day, { name, regional }]));
}
