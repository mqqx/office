import type Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { describeDrafts, MODEL } from './describe.ts';

const drafts = [
	{
		id: '2026-10-27|1@08:00',
		client: 'Muster Software GmbH',
		topics: ['Intern', 'Kunde A'],
		activity: ['site-one: feat(broker): own listener for the public endpoint']
	},
	{
		id: '2026-10-27|1@12:00',
		client: 'Muster Software GmbH',
		topics: ['Intern', 'Kunde A'],
		activity: ['api: fix(cache): reload the routes every minute']
	}
];

/** A client whose parse call answers with the given output and records the request */
function fakeClient(output: unknown, stop_reason = 'end_turn') {
	const requests: Record<string, unknown>[] = [];
	const client = {
		messages: {
			parse: async (request: Record<string, unknown>) => {
				requests.push(request);
				return { stop_reason, parsed_output: output };
			}
		}
	} as unknown as Anthropic;
	return { client, requests };
}

describe('describeDrafts', () => {
	it('shouldTakeDescriptionsAndKnownTopics_whenModelAnswers', async () => {
		const { client, requests } = fakeClient({
			entries: [
				{ id: '2026-10-27|1@08:00', topic: 'Kunde A', description: 'Eigener Listener für MQTT' },
				{ id: '2026-10-27|1@12:00', topic: 'Erfunden', description: 'Routen-Cache neu laden' },
				{ id: 'unknown', topic: 'Intern', description: 'Nicht angefragt' }
			]
		});

		const described = await describeDrafts(
			drafts,
			[{ client: 'Muster Software GmbH', topic: 'Intern', description: 'Wartung Cluster' }],
			client
		);

		expect([...described]).toEqual([
			['2026-10-27|1@08:00', { topic: 'Kunde A', description: 'Eigener Listener für MQTT' }],
			['2026-10-27|1@12:00', { topic: null, description: 'Routen-Cache neu laden' }]
		]);
		expect(requests[0].model).toBe(MODEL);
		const prompt = (requests[0].messages as { content: string }[])[0].content;
		expect(prompt).toContain('Muster Software GmbH | Intern | Wartung Cluster');
		expect(prompt).toContain('- api: fix(cache): reload the routes every minute');
	});

	it('shouldDescribeNothing_whenModelRefuses', async () => {
		const { client } = fakeClient(null, 'refusal');

		expect((await describeDrafts(drafts, [], client)).size).toBe(0);
	});

	it('shouldNotCallTheModel_whenThereIsNothingToDescribe', async () => {
		const { client, requests } = fakeClient({ entries: [] });

		await describeDrafts([], [], client);

		expect(requests).toEqual([]);
	});
});
