import { TYPST_BIN, TYPST_ROOT } from '$app/env/private';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { markAsZugferd } from './zugferd.ts';

/** PDF/A only takes text its fonts can print; the message names the character */
export class UnprintableText extends Error {}

/**
 * Sets the invoice with the same Typst template the command line uses (invoice/template.typ).
 * The data goes in as JSON, the PDF comes back on stdout; nothing touches the disk.
 * With the invoice as XML in `zugferd` it becomes a ZUGFeRD PDF.
 */
export async function renderPdf(data: object): Promise<Uint8Array> {
	if (!('zugferd' in data)) return typst(data);
	return markAsZugferd(await typst(data, ['--pdf-standard', 'a-3b']));
}

function typst(data: unknown, options: string[] = []): Promise<Uint8Array> {
	const args = [
		'compile',
		'--root',
		TYPST_ROOT,
		'--font-path',
		join(TYPST_ROOT, 'fonts'),
		'--ignore-system-fonts',
		'--format',
		'pdf',
		...options,
		'--input',
		`data=${JSON.stringify(data)}`,
		join(TYPST_ROOT, 'invoice/app.typ'),
		'-'
	];
	return new Promise((resolve, reject) => {
		execFile(
			TYPST_BIN,
			args,
			{ encoding: 'buffer', maxBuffer: 20 * 1024 * 1024, timeout: 30_000 },
			(error, stdout, stderr) => {
				const unprintable = /the text `"(.+?)"` could not be displayed/.exec(stderr.toString());
				if (unprintable) reject(new UnprintableText(unprintable[1]));
				else if (error) reject(new Error(`typst failed: ${stderr.toString() || error.message}`));
				else resolve(new Uint8Array(stdout));
			}
		);
	});
}
