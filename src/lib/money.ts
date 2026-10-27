/** Rounds to cents the way the PDF does, so the app and the invoice never disagree. */
export function cents(value: number): number {
	return Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100;
}

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const decimal = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

export const formatEuro = (value: number) => euro.format(value);
export const formatHours = (value: number) => decimal.format(value);

/** Parses German or plain input: "1.234,50", "1234,5", "1234.50" */
export function parseAmount(input: string): number | null {
	const s = input.trim().replace(/\s|€/g, '');
	if (!s) return null;
	const normalised = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
	const value = Number(normalised);
	return Number.isFinite(value) ? value : null;
}
