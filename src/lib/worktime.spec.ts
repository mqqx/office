import { describe, expect, it } from 'vitest';
import { breaksBefore, dayLines, dayWarnings, giveWay, inOrder, overlaps } from './worktime.ts';

const span = (start: string, end: string, hours: number) => ({ start, end, hours });

describe('dayWarnings', () => {
	it('shouldWarnNothing_whenDayStaysWithinLimits', () => {
		expect(dayWarnings([span('08:00', '12:00', 4), span('12:30', '16:00', 3.5)])).toEqual([]);
		expect(dayWarnings([span('08:00', '14:00', 6)])).toEqual([]);
		expect(dayWarnings([])).toEqual([]);
	});

	it('shouldWarn_whenDayExceedsEightHours', () => {
		expect(dayWarnings([{ start: null, end: null, hours: 8.25 }])).toEqual([
			'8h 15m Arbeitszeit, mehr als 8 h.'
		]);
	});

	it('shouldWarn_whenBreakIsShortAfterSixHours', () => {
		expect(dayWarnings([span('08:00', '11:00', 3), span('11:15', '14:30', 3.25)])).toEqual([
			'15 min Pause; bei mehr als 6 h sind 30 min nötig.'
		]);
	});

	it('shouldAskFor45Minutes_whenDayExceedsNineHours', () => {
		expect(dayWarnings([span('07:00', '12:00', 5), span('12:30', '17:15', 4.75)])).toEqual([
			'9h 45m Arbeitszeit, mehr als 8 h.',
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

	it('shouldWarn_whenSpansOfOneClientOverlap', () => {
		expect(
			dayWarnings([
				{ ...span('08:00', '10:00', 2), clientId: 1 },
				{ ...span('09:30', '11:00', 1.5), clientId: 1 }
			])
		).toEqual(['Zeiten desselben Kunden überschneiden sich.']);
	});

	it('shouldNotWarn_whenSpansOfDifferentClientsOverlap', () => {
		expect(
			dayWarnings([
				{ ...span('08:00', '10:00', 2), clientId: 1 },
				{ ...span('09:30', '11:00', 1.5), clientId: 2 }
			])
		).toEqual([]);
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

describe('breaksBefore', () => {
	it('shouldCountTheGap_whenTimesDontFollowEachOther', () => {
		expect(breaksBefore([span('05:00', '07:15', 2.25), span('07:45', '08:00', 0.25)])).toEqual([
			0, 30
		]);
	});

	it('shouldShowNoBreak_whenGapIsUnderFifteenMinutesOrBlocksOverlap', () => {
		expect(
			breaksBefore([
				span('08:00', '10:00', 2),
				span('10:10', '11:00', 0.75),
				span('10:30', '12:00', 1.5)
			])
		).toEqual([0, 0, 0]);
	});

	it('shouldMeasureFromTheLatestEnd_whenAnEarlierBlockRunsLonger', () => {
		expect(
			breaksBefore([
				span('08:00', '12:00', 4),
				span('09:00', '10:00', 1),
				span('12:30', '13:00', 0.5)
			])
		).toEqual([0, 0, 30]);
	});

	it('shouldCountBilledBlocks_whenTheyFillTheGap', () => {
		expect(
			breaksBefore(
				[span('08:00', '09:00', 1), span('10:00', '11:00', 1)],
				[span('09:00', '10:00', 1)]
			)
		).toEqual([0, 0]);
	});

	it('shouldSkipRowsWithoutTimes_whenDurationOnly', () => {
		expect(
			breaksBefore([
				span('08:00', '09:00', 1),
				null,
				{ start: null, end: null, hours: 1 },
				span('09:30', '10:00', 0.5)
			])
		).toEqual([0, 0, 0, 30]);
	});
});

describe('giveWay', () => {
	it('shouldSplitInTwo_whenWinnerLiesInside', () => {
		expect(giveWay(span('14:00', '15:00', 1), span('12:00', '17:00', 5))).toEqual([
			span('12:00', '14:00', 2),
			span('15:00', '17:00', 2)
		]);
	});

	it('shouldTrimTheStart_whenWinnerCoversIt', () => {
		expect(giveWay(span('11:00', '13:00', 2), span('12:00', '17:00', 5))).toEqual([
			span('13:00', '17:00', 4)
		]);
	});

	it('shouldTrimTheEnd_whenWinnerCoversIt', () => {
		expect(giveWay(span('16:00', '18:00', 2), span('12:00', '17:00', 5))).toEqual([
			span('12:00', '16:00', 4)
		]);
	});

	it('shouldLeaveNothing_whenWinnerCoversItAll', () => {
		expect(giveWay(span('11:00', '18:00', 7), span('12:00', '17:00', 5))).toEqual([]);
		expect(giveWay(span('12:00', '17:00', 5), span('12:00', '17:00', 5))).toEqual([]);
	});

	it('shouldKeepItAsItIs_whenTheyOnlyTouch', () => {
		expect(giveWay(span('17:00', '18:00', 1), span('12:00', '17:00', 5))).toEqual([
			span('12:00', '17:00', 5)
		]);
		expect(giveWay(span('17:00', '18:00', 1), { start: null, end: null, hours: 2 })).toEqual([
			{ start: null, end: null, hours: 2 }
		]);
	});

	it('shouldSplitAcrossMidnight_whenLoserEndsNextDay', () => {
		expect(giveWay(span('23:30', '00:15', 0.75), span('22:00', '01:00', 3))).toEqual([
			span('22:00', '23:30', 1.5),
			span('00:15', '01:00', 0.75)
		]);
	});
});

describe('inOrder', () => {
	const row = (time: string) => ({
		time,
		span: time.includes('-')
			? span(time.split('-')[0], time.split('-')[1], 1)
			: time
				? { start: null, end: null, hours: 1 }
				: null
	});
	const times = (rows: ReturnType<typeof row>[]) => inOrder(rows, (r) => r.span).map((r) => r.time);

	it('shouldSortSpansByStart_whenTypedOutOfOrder', () => {
		expect(times([row('08:15-10:15'), row('07:45-08:15'), row('14:45-15:00')])).toEqual([
			'07:45-08:15',
			'08:15-10:15',
			'14:45-15:00'
		]);
	});

	it('shouldKeepRowsWithoutSpanAfterwards_whenInTheirOrder', () => {
		expect(times([row('1,5'), row('09:00-10:00'), row(''), row('08:00-09:00')])).toEqual([
			'08:00-09:00',
			'09:00-10:00',
			'1,5',
			''
		]);
	});
});

describe('dayLines', () => {
	let id = 0;
	const entry = (clientName: string, start: string | null, end: string | null, hours: number) => ({
		id: ++id,
		clientId: clientName.length,
		clientName,
		start,
		end,
		hours
	});

	it('shouldOrderByTimeWithHeadingsAndBreaks_whenClientsAlternate', () => {
		const lines = dayLines([
			entry('Beta', '13:00', '14:00', 1),
			entry('Alpha', '08:00', '10:00', 2),
			entry('Alpha', '10:00', '12:15', 2.25),
			entry('Alpha', null, null, 0.5)
		]);

		expect(
			lines.map((l) =>
				l.kind === 'client'
					? `${l.clientName} ${l.hours}`
					: l.kind === 'break'
						? `Pause ${l.minutes}`
						: `${l.entry.start ?? '-'}`
			)
		).toEqual(['Alpha 4.25', '08:00', '10:00', 'Pause 45', 'Beta 1', '13:00', 'Alpha 0.5', '-']);
	});

	it('shouldShowNoBreak_whenGapIsShorterThan15Minutes', () => {
		const lines = dayLines([
			entry('Alpha', '08:00', '10:00', 2),
			entry('Alpha', '10:10', '11:00', 0.75)
		]);

		expect(lines.map((l) => l.kind)).toEqual(['client', 'entry', 'entry']);
	});
});
