import { describe, expect, it } from 'vitest';
import { nextPeriod } from './days.ts';
import { nextInstalment, nextNumber, resolveItems, totals, type Item } from './invoice.ts';
import { parseAmount } from './money.ts';

const hourly: Item = {
	description: 'Softwareentwicklung',
	quantity: 0,
	unit: 'Std.',
	price: 60,
	fromTime: true
};

describe('totals', () => {
	it('shouldBillTrackedHours_whenItemCountsTime', () => {
		expect(totals(resolveItems([hourly], 57.75), 'reverse-charge', 19)).toEqual({
			net: 3465,
			vat: 0,
			gross: 3465
		});
	});

	it('shouldAddVatRoundedToCents_whenTaxIsVat', () => {
		const item: Item = { description: 'Pauschale', quantity: 1, unit: 'Monat', price: 208.33 };
		expect(totals([item], 'vat', 19)).toEqual({ net: 208.33, vat: 39.58, gross: 247.91 });
	});
});

describe('nextInstalment', () => {
	it('shouldCountOn_whenInstalmentIsNotTheLast', () => {
		expect(nextInstalment('Monat 3 von 24')).toBe('Monat 4 von 24');
	});

	it('shouldStayUnchanged_whenInstalmentIsTheLast', () => {
		expect(nextInstalment('Monat 24 von 24')).toBe('Monat 24 von 24');
	});

	it('shouldStayUnchanged_whenTextHasNoInstalment', () => {
		expect(nextInstalment('Softwareentwicklung')).toBe('Softwareentwicklung');
	});
});

describe('nextNumber', () => {
	it('shouldIncrement_whenNumberIsPlain', () => {
		expect(nextNumber('900041')).toBe('900042');
	});

	it('shouldKeepWidth_whenNumberHasLeadingZeros', () => {
		expect(nextNumber('0099')).toBe('0100');
	});
});

describe('nextPeriod', () => {
	it('shouldMoveToNextWholeMonth_whenPeriodIsAWholeMonth', () => {
		expect(nextPeriod({ from: '2026-01-01', to: '2026-01-31' })).toEqual({
			from: '2026-02-01',
			to: '2026-02-28'
		});
	});

	it('shouldMoveIntoNextYear_whenPeriodIsDecember', () => {
		expect(nextPeriod({ from: '2026-12-01', to: '2026-12-31' })).toEqual({
			from: '2027-01-01',
			to: '2027-01-31'
		});
	});

	it('shouldMoveByItsLength_whenPeriodIsNotAMonth', () => {
		expect(nextPeriod({ from: '2026-10-05', to: '2026-10-11' })).toEqual({
			from: '2026-10-12',
			to: '2026-10-18'
		});
	});
});

describe('parseAmount', () => {
	it('shouldReadGermanNotation_whenCommaIsDecimalSeparator', () => {
		expect(parseAmount('1.234,50 €')).toBe(1234.5);
	});

	it('shouldReadPlainNotation_whenPointIsDecimalSeparator', () => {
		expect(parseAmount('57.75')).toBe(57.75);
	});

	it('shouldReturnNull_whenInputIsNotANumber', () => {
		expect(parseAmount('abc')).toBeNull();
	});
});
