/** Countries a sender or client can be in, as ISO 3166 codes: the EU, its neighbours and a few more */
const CODES =
	'AT AU BE BG CA CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT JP LI LT LU LV MT NL NO PL PT RO SE SG SI SK TH US'.split(
		' '
	);

const names = new Intl.DisplayNames('de', { type: 'region' });
export const countryName = (code: string) => names.of(code) ?? code;

export const isCountry = (code: string) => CODES.includes(code);

export const COUNTRIES = CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) =>
	a.name.localeCompare(b.name, 'de')
);
