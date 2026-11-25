import { encode } from 'uqr';

/**
 * The EPC QR code ("GiroCode") of EPC069-12 v3.1: a SEPA credit transfer that a banking app
 * fills in from a scan. Version 002 makes the BIC optional; character set 1 is UTF-8.
 */
export interface Transfer {
	holder: string;
	iban: string;
	bic: string;
	/** In euros, the only currency the standard allows */
	amount: number;
	/** Unstructured remittance information, the Verwendungszweck */
	reference: string;
}

const MAX_AMOUNT = 999_999_999.99;

/** One line of the payload: no line breaks of its own and no more characters than allowed */
const field = (value: string, max: number) =>
	[...value.replace(/\s*[\r\n]+\s*/g, ' ').trim()].slice(0, max).join('');

const compact = (value: string) => value.replace(/\s/g, '').toUpperCase();

/** The payload, or null when the transfer could not be paid as it stands */
export function girocode(transfer: Transfer): string | null {
	const iban = compact(transfer.iban);
	const amount = Math.round(transfer.amount * 100) / 100;
	if (!iban || !(amount >= 0.01 && amount <= MAX_AMOUNT)) return null;
	return [
		'BCD',
		'002',
		'1',
		'SCT',
		compact(transfer.bic),
		field(transfer.holder, 70),
		iban,
		`EUR${amount.toFixed(2)}`,
		'', // purpose code
		'', // structured creditor reference, left empty for the unstructured one
		field(transfer.reference, 140)
	].join('\n');
}

/**
 * The code as an SVG of its own size, error correction M as the standard asks, with a white
 * quiet zone of four modules so it scans on a tinted background too.
 */
export function qrSvg(text: string): string {
	const border = 4;
	const { data } = encode(text, { ecc: 'M', border: 0 });
	const size = data.length + 2 * border;
	const modules = data.flatMap((row, y) =>
		row.flatMap((dark, x) => (dark ? [`M${x + border} ${y + border}h1v1h-1z`] : []))
	);
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
		`<rect width="${size}" height="${size}" fill="#fff"/>` +
		`<path d="${modules.join('')}" fill="#000"/></svg>`
	);
}
