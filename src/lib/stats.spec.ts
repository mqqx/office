import { describe, expect, it } from 'vitest';
import { matches, summarize, weekTotals, type StatEntry } from './stats.ts';

const entry = (
	day: string,
	hours: number,
	description: string,
	topic: string | null = null
): StatEntry => ({
	day,
	hours,
	clientId: 1,
	clientName: 'Muster Software GmbH',
	topic,
	description,
	rate: 60
});

const entries = [
	entry('2026-10-26', 2, 'Renovate-MRs prüfen', 'Intern'),
	entry('2026-10-26', 4, 'Sync-Report erweitern', 'Muster'),
	entry('2026-10-30', 1.5, 'Renovate Konfiguration', 'Intern'),
	entry('2026-11-02', 8, 'Cluster-Wartung', 'Intern')
];

describe('summarize', () => {
	it('shouldAverageOverWorkedDays_likeTheOldSheet', () => {
		const s = summarize(entries);
		expect(s.days).toBe(3);
		expect(s.hours).toBe(15.5);
		expect(s.perDay).toBeCloseTo(15.5 / 3);
		expect(s.perWeek).toBeCloseTo((15.5 / 3) * 5);
		expect(s.value).toBe(930);
	});

	it('shouldSplitByMonthAndIsoWeek_whenAWeekSpansTwoMonths', () => {
		const s = summarize(entries);
		expect(s.months.map((m) => [m.key, m.hours])).toEqual([
			['2026-10', 7.5],
			['2026-11', 8]
		]);
		expect(s.weeks.map((w) => [w.key, w.days, w.hours, w.from])).toEqual([
			['2026-W44', 2, 7.5, '2026-10-26'],
			['2026-W45', 1, 8, '2026-11-02']
		]);
	});

	it('shouldReportShareAndEntries_whenSearching', () => {
		const s = summarize(entries, 'renovate');
		expect(s.hitHours).toBe(3.5);
		expect(s.hits.map((h) => h.day)).toEqual(['2026-10-30', '2026-10-26']);
		expect(s.weeks[0].hitHours).toBe(3.5);
	});

	it('shouldGroupByClientAndTopic_whenSortedByHours', () => {
		expect(summarize(entries).groups.map((g) => [g.topic, g.hours])).toEqual([
			['Intern', 11.5],
			['Muster', 4]
		]);
	});
});

describe('matches', () => {
	it('shouldRequireEveryWord_whenQueryHasSeveral', () => {
		expect(matches(entries[0], 'intern RENOVATE')).toBe(true);
		expect(matches(entries[0], 'intern cluster')).toBe(false);
		expect(matches(entries[0], '  ')).toBe(false);
	});
});

describe('weekTotals', () => {
	it('shouldListEveryWeekOfTheMonth_whenSomeHaveNoHours', () => {
		expect(weekTotals('2026-10', entries).map(({ week, hours }) => [week, hours])).toEqual([
			[40, 0],
			[41, 0],
			[42, 0],
			[43, 0],
			[44, 7.5]
		]);
	});

	it('shouldCountOnlyTheMonthsWeekdays_whenAWeekSpansTwoMonths', () => {
		const [first, , , , last] = weekTotals('2026-10', entries);
		// Thursday and Friday; 3 October falls on a Saturday, so it takes no workday
		expect(first).toMatchObject({ week: 40, workdays: 2, off: [] });
		expect(last).toMatchObject({ week: 44, workdays: 5 });
	});

	it('shouldLeaveOutDaysOff_whenTheyFallOnAWeekday', () => {
		const [, , , christmas, newYearsEve] = weekTotals('2026-12', []);
		expect(christmas.workdays).toBe(3);
		expect(christmas.off.map((h) => h.name)).toEqual(['Heiligabend', '1. Weihnachtstag']);
		expect(newYearsEve).toMatchObject({ week: 53, workdays: 3 });
	});

	it('shouldStartWithLastYearsWeek_whenTheMonthBeginsInIt', () => {
		const totals = weekTotals('2027-01', [{ day: '2027-01-02', hours: 3 }]);
		expect(totals.map((t) => t.week)).toEqual([53, 1, 2, 3, 4]);
		expect(totals[0]).toMatchObject({ week: 53, hours: 3, workdays: 0 });
		expect(totals[1].off).toEqual([
			{ day: '2027-01-06', name: 'Heilige Drei Könige', regional: true }
		]);
	});
});
