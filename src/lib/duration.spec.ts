import { describe, expect, it } from 'vitest';
import { isoWeek } from './days.ts';
import { formatDuration, formatTime, parseDuration, parsePastedRows } from './duration.ts';

const hours = (h: number) => ({ hours: h, start: null, end: null });

describe('parseDuration', () => {
	it('shouldReadHours_whenGivenAsDecimalClockOrUnits', () => {
		expect(parseDuration('1,5')).toEqual(hours(1.5));
		expect(parseDuration('1.75')).toEqual(hours(1.75));
		expect(parseDuration('1:30')).toEqual(hours(1.5));
		expect(parseDuration('90m')).toEqual(hours(1.5));
		expect(parseDuration('45 min')).toEqual(hours(0.75));
		expect(parseDuration('1h 15m')).toEqual(hours(1.25));
		expect(parseDuration('2h')).toEqual(hours(2));
	});

	it('shouldRoundToQuarterHours_whenMinutesAreUneven', () => {
		expect(parseDuration('1:20')).toEqual(hours(1.25));
		expect(parseDuration('0,6')).toEqual(hours(0.5));
	});

	it('shouldKeepTheSpan_whenGivenFromTo', () => {
		expect(parseDuration('9-10:30')).toEqual({ hours: 1.5, start: '09:00', end: '10:30' });
		expect(parseDuration('09:00 – 10:30')).toEqual({ hours: 1.5, start: '09:00', end: '10:30' });
		expect(parseDuration('0905-1000')).toEqual({ hours: 1, start: '09:00', end: '10:00' });
	});

	it('shouldEndOnTheNextDay_whenSpanCrossesMidnight', () => {
		expect(parseDuration('23:00-1:00')).toEqual({ hours: 2, start: '23:00', end: '01:00' });
	});

	it('shouldReturnNull_whenNothingBillableIsLeft', () => {
		expect(parseDuration('')).toBeNull();
		expect(parseDuration('0:05')).toBeNull();
		expect(parseDuration('25')).toBeNull();
		expect(parseDuration('viel')).toBeNull();
		expect(parseDuration('9-25:00')).toBeNull();
	});
});

describe('formatDuration', () => {
	it('shouldShowTheSpan_whenEntryHasOne', () => {
		expect(formatDuration({ hours: 1.5, start: '09:00', end: '10:30' })).toBe('09:00–10:30');
		expect(formatDuration(hours(1.25))).toBe('1h 15m');
	});
});

describe('formatTime', () => {
	it('shouldShowHoursAndMinutes_whenGivenDecimalHours', () => {
		expect(formatTime(2.25)).toBe('2h 15m');
		expect(formatTime(0.75)).toBe('45m');
		expect(formatTime(8)).toBe('8h');
		expect(formatTime(152.5)).toBe('152h 30m');
	});

	it('shouldReadBackTheSameHours_whenParsed', () => {
		expect(parseDuration(formatTime(1.25))?.hours).toBe(1.25);
	});
});

describe('parsePastedRows', () => {
	it('shouldReadSpanAndTopic_whenPastedFromTheOldSheet', () => {
		const text =
			'03:45:00\t04:30:00\t0:45:00\tIntern: Renovate-MRs prüfen\n\n05:00:00\t07:00:00\t2:00:00\tMuster: Sync-Report';
		expect(parsePastedRows(text)).toEqual([
			{ time: '03:45–04:30', topic: 'Intern', description: 'Renovate-MRs prüfen' },
			{ time: '05:00–07:00', topic: 'Muster', description: 'Sync-Report' }
		]);
	});

	it('shouldFindTheDuration_whenRowHasNoSpan', () => {
		expect(parsePastedRows('Code-Review\t1,5')).toEqual([
			{ time: '1,5', topic: '', description: 'Code-Review' }
		]);
	});
});

describe('isoWeek', () => {
	it('shouldCountWeeksFromTheFirstThursday_whenYearStartsMidWeek', () => {
		expect(isoWeek('2026-10-27')).toEqual({ year: 2026, week: 44, monday: '2026-10-26' });
		expect(isoWeek('2027-01-01')).toEqual({ year: 2026, week: 53, monday: '2026-12-28' });
		expect(isoWeek('2026-01-01')).toEqual({ year: 2026, week: 1, monday: '2025-12-29' });
	});
});
