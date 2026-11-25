import { describe, expect, it } from 'vitest';
import { girocode, qrSvg } from './epc.ts';

const transfer = {
	holder: 'Tom Tester',
	iban: 'DE02 1203 0000 0000 2020 51',
	bic: 'BYLADEM1001',
	amount: 1234.5,
	reference: 'Kundennummer 10001 - Rechnungsnummer 900001'
};

describe('girocode', () => {
	it('shouldEncodeEveryFieldInEpcOrder_whenTransferIsComplete', () => {
		expect(girocode(transfer)).toBe(
			[
				'BCD',
				'002',
				'1',
				'SCT',
				'BYLADEM1001',
				'Tom Tester',
				'DE02120300000000202051',
				'EUR1234.50',
				'',
				'',
				'Kundennummer 10001 - Rechnungsnummer 900001'
			].join('\n')
		);
	});

	it('shouldLeaveBicEmpty_whenAccountHasNone', () => {
		expect(girocode({ ...transfer, bic: '' })!.split('\n')[4]).toBe('');
	});

	it('shouldNormaliseBic_whenTypedWithSpacesOrLowercase', () => {
		expect(girocode({ ...transfer, bic: 'byla dem1 001' })!.split('\n')[4]).toBe('BYLADEM1001');
	});

	it.each([
		[0.01, 'EUR0.01'],
		[1, 'EUR1.00'],
		[1234.5, 'EUR1234.50'],
		[0.1 + 0.2, 'EUR0.30'],
		[999999999.99, 'EUR999999999.99']
	])('shouldWriteAmount_whenItIs %s', (amount, expected) => {
		expect(girocode({ ...transfer, amount })!.split('\n')[7]).toBe(expected);
	});

	it.each([0, -50, 1_000_000_000])('shouldReturnNull_whenAmountIs %s', (amount) => {
		expect(girocode({ ...transfer, amount })).toBeNull();
	});

	it('shouldReturnNull_whenIbanIsMissing', () => {
		expect(girocode({ ...transfer, iban: ' ' })).toBeNull();
	});

	it('shouldCutNameAndReferenceToTheirLimits_whenTooLong', () => {
		const lines = girocode({
			...transfer,
			holder: 'n'.repeat(80),
			reference: 'r'.repeat(150)
		})!.split('\n');

		expect(lines[5]).toHaveLength(70);
		expect(lines[10]).toHaveLength(140);
	});

	it('shouldKeepLinesIntact_whenNameOrReferenceHaveLineBreaks', () => {
		const lines = girocode({ ...transfer, holder: 'Tom\nTester', reference: 'a\r\nb' })!.split(
			'\n'
		);

		expect(lines).toHaveLength(11);
		expect(lines[5]).toBe('Tom Tester');
		expect(lines[10]).toBe('a b');
	});
});

describe('qrSvg', () => {
	it('shouldDrawSquareSvgWithQuietZone_whenGivenText', () => {
		const svg = qrSvg('BCD\n002');

		expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 (\d+) \1"/);
		expect(svg).toContain('<path');
	});
});
