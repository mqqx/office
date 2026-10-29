import { describe, expect, it } from 'vitest';
import { easter, holidays } from './holidays.ts';

describe('easter', () => {
	it('shouldMatchTheChurchCalendar_whenGivenKnownYears', () => {
		expect(easter(2024)).toBe('2024-03-31');
		expect(easter(2026)).toBe('2026-04-05');
		expect(easter(2027)).toBe('2027-03-28');
		expect(easter(2038)).toBe('2038-04-25');
	});
});

describe('holidays', () => {
	it('shouldPlaceTheMovableHolidays_relativeToEaster', () => {
		const days = holidays(2026);
		expect(days.get('2026-04-03')?.name).toBe('Karfreitag');
		expect(days.get('2026-04-06')?.name).toBe('Ostermontag');
		expect(days.get('2026-05-14')?.name).toBe('Christi Himmelfahrt');
		expect(days.get('2026-05-25')?.name).toBe('Pfingstmontag');
		expect(days.get('2026-06-04')).toEqual({ name: 'Fronleichnam', regional: true });
	});

	it('shouldMarkOnlyBavariasHolidaysAsRegional_whenListingAYear', () => {
		const regional = [...holidays(2026)].filter(([, h]) => h.regional).map(([day]) => day);
		expect(regional).toEqual(['2026-01-06', '2026-06-04', '2026-08-15', '2026-11-01']);
		expect(holidays(2026).get('2026-12-24')).toEqual({ name: 'Heiligabend', regional: false });
	});
});
