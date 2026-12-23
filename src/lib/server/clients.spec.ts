import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getClient, printedAddress } from './clients.ts';
import { migrateTo, openDb } from './db.ts';

describe('addresses from before postcode and town had their own fields', () => {
	let dir: string;
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), 'office-db-'));
	});
	afterEach(() => rmSync(dir, { recursive: true }));

	it.each([
		['Teststraße 1\n12345 Musterstadt', '12345', 'Musterstadt'],
		['z. Hd. Tom Tester\nTestweg 2\n54321 Bad Muster', '54321', 'Bad Muster'],
		['1 Example Road\nLondon SW1A 1AA', null, null],
		['12345 Musterstadt', null, null]
	])('shouldPrintTheSame_afterSplitting %j', (address, postcode, city) => {
		const file = join(dir, 'office.db');
		const old = new DatabaseSync(file);
		migrateTo(old, 9);
		old
			.prepare("INSERT INTO client (id, number, name, address) VALUES (1, '10001', 'Muster', ?)")
			.run(address);
		old.close();

		const db = openDb(file);
		const client = getClient(db, 1)!;
		db.close();

		expect([client.postcode, client.city]).toEqual([postcode, city]);
		expect(printedAddress(client)).toEqual(address.split('\n'));
	});

	it('shouldNameTheCountry_onlyAbroad', () => {
		const address = { address: 'Testgasse 1', postcode: '1010', city: 'Wien' };

		expect(printedAddress({ ...address, country: 'AT' })).toEqual([
			'Testgasse 1',
			'1010 Wien',
			'Österreich'
		]);
		expect(printedAddress({ ...address, country: 'DE' })).toEqual(['Testgasse 1', '1010 Wien']);
	});
});
