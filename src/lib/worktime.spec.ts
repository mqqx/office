import { describe, expect, it } from 'vitest';
import { dayWarnings, overlaps } from './worktime.ts';

const span = (start: string, end: string, hours: number) => ({ start, end, hours });

describe('dayWarnings', () => {
	it('shouldWarnNothing_whenDayStaysWithinLimits', () => {
		expect(dayWarnings([span('08:00', '12:00', 4), span('12:30', '16:00', 3.5)])).toEqual([]);
		expect(dayWarnings([span('08:00', '14:00', 6)])).toEqual([]);
		expect(dayWarnings([])).toEqual([]);
	});

	it('shouldWarn_whenDayExceedsEightHours', () => {
		expect(dayWarnings([{ start: null, end: null, hours: 8.25 }])).toEqual([
			'8,25 h Arbeitszeit, mehr als 8 h.'
		]);
	});

	it('shouldWarn_whenBreakIsShortAfterSixHours', () => {
		expect(dayWarnings([span('08:00', '11:00', 3), span('11:15', '14:30', 3.25)])).toEqual([
			'15 min Pause; bei mehr als 6 h sind 30 min nötig.'
		]);
	});

	it('shouldAskFor45Minutes_whenDayExceedsNineHours', () => {
		expect(dayWarnings([span('07:00', '12:00', 5), span('12:30', '17:15', 4.75)])).toEqual([
			'9,75 h Arbeitszeit, mehr als 8 h.',
			'30 min Pause; bei mehr als 9 h sind 45 min nötig.'
		]);
	});

	it('shouldAddUpBreaks_whenSpreadOverTheDay', () => {
		expect(
			dayWarnings([
				span('08:00', '10:00', 2),
				span('10:15', '13:00', 2.75),
				span('13:15', '15:00', 1.75)
			])
		).toEqual([]);
	});

	it('shouldNotJudgeBreaks_whenABlockHasNoTimes', () => {
		expect(dayWarnings([span('08:00', '12:00', 4), { start: null, end: null, hours: 3 }])).toEqual(
			[]
		);
	});

	it('shouldWarn_whenSpansOverlap', () => {
		expect(dayWarnings([span('08:00', '10:00', 2), span('09:30', '11:00', 1.5)])).toEqual([
			'Zeiten überschneiden sich.'
		]);
	});

	it('shouldCountAcrossMidnight_whenSpanEndsNextDay', () => {
		expect(dayWarnings([span('19:00', '23:00', 4), span('23:15', '01:30', 2.25)])).toEqual([
			'15 min Pause; bei mehr als 6 h sind 30 min nötig.'
		]);
	});
});

describe('overlaps', () => {
	it('shouldPairOverlappingSpans_whenTimesCross', () => {
		expect(
			overlaps([
				span('08:00', '10:00', 2),
				span('10:00', '11:00', 1),
				span('09:30', '10:30', 1),
				{ start: null, end: null, hours: 1 }
			])
		).toEqual([
			[0, 2],
			[1, 2]
		]);
	});
});
