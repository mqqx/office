import { describe, expect, it } from 'vitest';
import { duplicateIban, selectBanks, selectionFromForm } from './banks.ts';

const banks = [{ iban: 'BE00 0000' }, { iban: 'DE00 0000' }];

function form(...ticked: string[]) {
	const data = new FormData();
	for (const iban of ticked) data.append('bank', iban);
	return data;
}

describe('selectionFromForm', () => {
	it('shouldStoreNull_whenAllAccountsAreTicked', () => {
		expect(selectionFromForm(form('BE00 0000', 'DE00 0000'), banks)).toBeNull();
	});

	it('shouldStoreIbansWithoutSpaces_whenSomeAreTicked', () => {
		expect(selectionFromForm(form('DE00 0000'), banks)).toEqual(['DE000000']);
	});

	it('shouldStoreEmptyList_whenNoneIsTicked', () => {
		expect(selectionFromForm(form(), banks)).toEqual([]);
	});
});

describe('selectBanks', () => {
	it('shouldFallBackToAllAccounts_whenChosenAccountWasRemoved', () => {
		expect(selectBanks(banks, ['XX000000'])).toEqual(banks);
	});

	it('shouldMatchIgnoringSpaces_whenIbanIsFormattedDifferently', () => {
		expect(selectBanks(banks, ['BE000000'])).toEqual([banks[0]]);
	});
});

describe('duplicateIban', () => {
	it('shouldFindIban_whenItIsListedTwiceWithDifferentSpacing', () => {
		expect(duplicateIban([...banks, { iban: 'de000000' }])).toBe('DE000000');
	});

	it('shouldReturnNull_whenIbansAreDistinct', () => {
		expect(duplicateIban(banks)).toBeNull();
	});
});
