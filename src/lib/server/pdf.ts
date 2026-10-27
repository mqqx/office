import { TYPST_BIN, TYPST_ROOT } from '$app/env/private';
import { execFile } from 'node:child_process';
import { join } from 'node:path';

/**
 * Sets the invoice with the same Typst template the command line uses (invoice/template.typ).
 * The data goes in as JSON, the PDF comes back on stdout; nothing touches the disk.
 */
export function renderPdf(data: unknown): Promise<Uint8Array> {
	const args = [
		'compile',
		'--root',
		TYPST_ROOT,
		'--font-path',
		join(TYPST_ROOT, 'fonts'),
		'--ignore-system-fonts',
		'--format',
		'pdf',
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
				if (error) reject(new Error(`typst failed: ${stderr.toString() || error.message}`));
				else resolve(new Uint8Array(stdout));
			}
		);
	});
}
