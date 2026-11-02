import { describe, expect, it } from 'vitest';
import { footerLine, footerParam, footerValues, parseFooterParam } from './footer.ts';

const sender = {
	name: 'Example Dev LLC',
	address: ['100 Example Street', 'Springfield'],
	taxIdLabel: 'EIN (US)',
	taxId: '00-0000000',
	website: 'example.com'
};

describe('footer', () => {
	it('shouldListEveryFilledInDetail_whenNothingWasChosen', () => {
		expect(footerLine(sender, null)).toEqual([
			'Example Dev LLC',
			'100 Example Street, Springfield',
			'EIN (US) 00-0000000',
			'example.com'
		]);
	});

	it('shouldListOnlyTheChosenDetails_whenSomeWereChosen', () => {
		expect(footerLine(sender, ['website', 'name'])).toEqual(['Example Dev LLC', 'example.com']);
	});

	it('shouldBeEmpty_whenNoneWereChosen', () => {
		expect(footerLine(sender, [])).toEqual([]);
	});

	it('shouldOfferNoEmail_whenTheSenderHasNone', () => {
		expect(Object.keys(footerValues(sender))).toEqual([
			'name',
			'address',
			'taxId',
			'website',
			'pages'
		]);
	});

	it('shouldKeepTheInvoicesFooter_whenTheDownloadChoosesNone', () => {
		expect(parseFooterParam(null)).toBeUndefined();
	});

	it('shouldReadTheChosenFields_whenTheDownloadChoosesSome', () => {
		expect(parseFooterParam(footerParam(['name', 'pages']))).toEqual(['name', 'pages']);
		expect(parseFooterParam('name,bogus')).toEqual(['name']);
	});

	it('shouldShowNothing_whenTheDownloadTicksNothing', () => {
		expect(parseFooterParam('')).toEqual([]);
	});
});
