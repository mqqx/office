import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';

/** Short lines from commit titles need no more than the smallest model */
export const MODEL = 'claude-haiku-5-5';

/** A drafted block to put into words */
export interface Draft {
	id: string;
	client: string;
	/** The client's topics, most used first */
	topics: string[];
	/** What happened, one line per activity: project and title */
	activity: string[];
}

/** An entry as the user wrote it, to copy the style and the topic choices from */
export interface Example {
	client: string;
	topic: string | null;
	description: string;
}

const SYSTEM = `Du formulierst Einträge einer Zeiterfassung für einen freiberuflichen Entwickler.
Jeder Block ist ein Zeitraum, für den nur die GitLab-Aktivität bekannt ist: Projekte und Titel
von Commits und Merge Requests, meist englisch und technisch.

Schreibe für jeden Block eine einzige kurze Zeile auf Deutsch, wie in den Beispielen des
Nutzers: Nominalstil ("Migration X auf Y inkl. Dokumentation", "Analyse und Behebung …"),
fachlich, ohne Commit-Präfixe wie fix: oder feat:, ohne Aufzählung jedes Commits. Fasse
zusammen, was erreicht wurde; Abhängigkeits-Updates höchstens als "Prüfung/Merge von
Renovate-MRs". Höchstens etwa 140 Zeichen.

Wähle das Thema aus den Themen des Kunden. Orientiere dich an den Beispielen: welche Projekte,
Kürzel oder Begriffe dort zu welchem Thema gehören. Passt keines erkennbar, nimm das erste
(meistgenutzte) Thema.`;

const Output = z.object({
	entries: z.array(z.object({ id: z.string(), topic: z.string(), description: z.string() }))
});

/**
 * German one-line descriptions and topics for drafted blocks, in the user's style. Blocks the
 * model leaves out or answers with an unknown topic keep what they had.
 */
export async function describeDrafts(
	drafts: Draft[],
	examples: Example[],
	client: Anthropic
): Promise<Map<string, { topic: string | null; description: string }>> {
	const described = new Map<string, { topic: string | null; description: string }>();
	if (!drafts.length) return described;

	const prompt = [
		'Beispiele bisheriger Einträge (Kunde | Thema | Tätigkeit):',
		...examples.map((e) => `${e.client} | ${e.topic ?? '-'} | ${e.description}`),
		'',
		'Blöcke:',
		...drafts.map((d) =>
			[
				`<block id="${d.id}">`,
				`Kunde: ${d.client}`,
				`Themen: ${d.topics.join(', ') || '-'}`,
				...d.activity.map((a) => `- ${a}`),
				'</block>'
			].join('\n')
		)
	].join('\n');

	const response = await client.messages.parse({
		model: MODEL,
		max_tokens: 16000,
		output_config: { effort: 'low', format: zodOutputFormat(Output) },
		system: SYSTEM,
		messages: [{ role: 'user', content: prompt }]
	});
	if (response.stop_reason === 'refusal' || !response.parsed_output) return described;

	const byId = new Map(drafts.map((d) => [d.id, d]));
	for (const entry of response.parsed_output.entries) {
		const draft = byId.get(entry.id);
		const description = entry.description.trim();
		if (!draft || !description) continue;
		described.set(entry.id, {
			topic: draft.topics.includes(entry.topic) ? entry.topic : null,
			description
		});
	}
	return described;
}
