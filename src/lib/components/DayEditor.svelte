<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { addDays, formatDay, formatWeekday } from '#lib/days.ts';
	import {
		formatBreak,
		formatDuration,
		formatTime,
		parseDuration,
		parsePastedRows
	} from '#lib/duration.ts';
	import {
		breaksBefore,
		dayWarnings,
		giveWay,
		inOrder,
		overlaps,
		type Span
	} from '#lib/worktime.ts';
	import type { Client } from '#lib/server/clients.ts';
	import type { TimeEntry } from '#lib/server/time.ts';
	import type { DaySuggestion } from '#lib/suggest.ts';
	import { gitlabSync } from './gitlab-sync.svelte.ts';

	interface Fields {
		clientId: string;
		topic: string;
		time: string;
		description: string;
	}
	interface Props {
		day: string;
		today: string;
		clients: Client[];
		/** The day's entries; billed ones show but can't change */
		entries: TimeEntry[];
		/** The latest earlier day with entries, offered as a template */
		copyFrom: TimeEntry[];
		topics: { clientId: number; topic: string }[];
		descriptions: string[];
		defaultClientId: number | null;
		/** Rows sent back by a failed save, so nothing typed is lost */
		submitted: Fields[] | null;
		problem: string | null;
		saved: boolean;
		/** Whether a GitLab token is set up, so the day's activity can be drafted into rows */
		canSuggest: boolean;
	}

	let {
		day,
		today,
		clients,
		entries,
		copyFrom,
		topics,
		descriptions,
		defaultClientId,
		submitted,
		problem,
		saved,
		canSuggest
	}: Props = $props();

	let nextId = 0;
	type Row = Fields & { id: number };
	const row = (fields: Fields): Row => ({ ...fields, id: nextId++ });
	const fromEntry = (e: TimeEntry): Fields => ({
		clientId: String(e.clientId),
		topic: e.topic ?? '',
		time: formatDuration(e),
		description: e.description
	});
	const isBlank = (r: Fields) => !r.time.trim() && !r.description.trim();
	/** A fresh row carries on with the client and topic of the one above it */
	const blank = (above?: Fields): Row =>
		row({
			clientId: above?.clientId ?? String(defaultClientId ?? clients[0].id),
			topic: above?.topic ?? '',
			time: '',
			description: ''
		});

	const locked = (e: TimeEntry) => !!e.invoiceId || e.billedOutside;
	const billed = $derived(entries.filter(locked));
	// The editor is keyed on the day's entries, so these props are its starting point only
	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(
		withBlank(sorted(submitted ?? entries.filter((e) => !locked(e)).map(fromEntry)).map(row))
	);

	/** Rows in order of time, those without a span after them as they were */
	function sorted<T extends Fields>(list: T[]): T[] {
		return inOrder(list, (r) => parseDuration(r.time));
	}

	/**
	 * Puts the rows in order of time, as soon as rows come in (pasted, accepted, copied) and when
	 * a time field is left; not while typing, so nothing moves under the cursor. Focus stays on,
	 * or goes on to, `focus`, wherever its row ends up.
	 */
	async function reorder(list: Row[], focus: EventTarget | null = document.activeElement) {
		const order = withBlank(sorted(list));
		if (order.length === rows.length && order.every((r, i) => r === rows[i])) return;
		rows = order;
		await tick();
		if (focus instanceof HTMLElement && focus.isConnected && document.activeElement !== focus)
			focus.focus();
	}

	function settle(event: FocusEvent) {
		void reorder(rows, event.relatedTarget);
	}

	function withBlank(list: Row[]): Row[] {
		const last = list.at(-1);
		return last && isBlank(last) ? list : [...list, blank(last)];
	}

	/** Every block of the day as typed so far, billed ones included */
	const spans = $derived([
		...billed,
		...rows.flatMap((r) => {
			const duration = parseDuration(r.time);
			return duration ? [{ ...duration, clientId: Number(r.clientId) }] : [];
		})
	]);
	const hours = $derived(spans.reduce((sum, s) => sum + s.hours, 0));

	/**
	 * Rows whose times overlap another block of the same client, billed ones included, which the
	 * save refuses (D10): what with. Across clients times may overlap (D20). A row overlapping a
	 * billed entry can't take priority (D21): billed entries never give way.
	 */
	const clashes = $derived.by(() => {
		const blocks = [
			...billed.map((e) => ({ span: e as Span, clientId: String(e.clientId), row: null })),
			...rows.map((r) => ({ span: parseDuration(r.time), clientId: r.clientId, row: r.id }))
		].filter((b): b is typeof b & { span: Span } => b.span !== null);
		const found = new Map<number, { with: string[]; billed: boolean }>();
		for (const [a, b] of overlaps(blocks.map((b) => b.span))) {
			if (blocks[a].clientId !== blocks[b].clientId) continue;
			for (const [self, other] of [
				[blocks[a], blocks[b]],
				[blocks[b], blocks[a]]
			]) {
				if (self.row === null) continue;
				const clash = found.get(self.row) ?? { with: [], billed: false };
				clash.with.push(formatDuration(other.span));
				clash.billed ||= other.row === null;
				found.set(self.row, clash);
			}
		}
		return found;
	});
	const warnings = $derived(dayWarnings(spans));
	/** The break before each row, as the month list shows it (D23); billed entries fill gaps too */
	const breaks = $derived(
		breaksBefore(
			rows.map((r) => parseDuration(r.time)),
			billed
		)
	);
	const clientTopics = $derived(
		Map.groupBy(topics, (t) => String(t.clientId)) as Map<string, typeof topics>
	);

	function typed(i: number) {
		if (i === rows.length - 1 && !isBlank(rows[i])) rows.push(blank(rows[i]));
	}

	function duplicate(i: number) {
		rows.splice(i + 1, 0, row({ ...rows[i], time: '' }));
	}

	function remove(i: number) {
		rows.splice(i, 1);
		rows = withBlank(rows);
	}

	/**
	 * The row takes priority (D21): every row of its client it overlaps gives up that time, split
	 * in two when the row lies inside it. Nothing is saved yet; a row it covers completely would
	 * go, so that is asked first.
	 */
	function prevail(i: number) {
		const winner = parseDuration(rows[i].time);
		if (!winner) return;
		const losers = rows.flatMap((r, k) => {
			const span = parseDuration(r.time);
			if (k === i || !span || r.clientId !== rows[i].clientId) return [];
			const left = giveWay(winner, span);
			return left.length === 1 && left[0] === span ? [] : [{ r, span, left }];
		});
		const gone = losers.filter(({ left }) => left.length === 0);
		const one = gone.length === 1;
		const question =
			`${formatDuration(winner)} überdeckt ${one ? 'diese Buchung' : 'diese Buchungen'} ganz, ` +
			`${one ? 'sie wird' : 'sie werden'} entfernt:\n\n` +
			gone.map(({ r, span }) => `${formatDuration(span)} ${r.description}`).join('\n');
		if (gone.length && !confirm(question)) return;
		const after = new Map(losers.map(({ r, left }) => [r.id, left]));
		rows = withBlank(
			sorted(
				rows.flatMap((r) => {
					const left = after.get(r.id);
					if (!left) return [r];
					return left.map((span, k) => {
						const time = `${span.start}–${span.end}`;
						return k === 0 ? Object.assign(r, { time }) : row({ ...r, time });
					});
				})
			)
		);
	}

	function copyPrevious() {
		rows = withBlank(
			sorted([...rows.filter((r) => !isBlank(r)), ...copyFrom.map((e) => row(fromEntry(e)))])
		);
	}

	const sync = gitlabSync;
	const clientName = (id: number) => clients.find((c) => c.id === id)?.name ?? '?';
	const suggested = $derived(sync.suggestions?.filter((s) => s.day === day) ?? []);
	/** Other days with suggestions, to go to */
	const otherDays = $derived(
		[...Map.groupBy(sync.suggestions?.filter((s) => s.day !== day) ?? [], (s) => s.day)].map(
			([d, list]) => ({ day: d, count: list.length, hours: list.reduce((h, s) => h + s.hours, 0) })
		)
	);

	/** A suggestion becomes an ordinary row, placed by its start among the rows with times */
	function accept(s: DaySuggestion) {
		void reorder([
			...rows,
			row({
				clientId: String(s.clientId),
				topic: s.topic ?? '',
				time: `${s.start}–${s.end}`,
				description: s.description
			})
		]);
		sync.resolve(s);
	}

	/** Rows that came from a paste, highlighted until edited or the day is saved */
	const pasted = new SvelteSet<number>();

	/** Lines copied from a spreadsheet become rows, put in order of time at once */
	function paste(event: ClipboardEvent, i: number) {
		const text = event.clipboardData?.getData('text/plain') ?? '';
		if (!/[\t\n]/.test(text.trim())) return;
		event.preventDefault();
		const lines = parsePastedRows(text).map((p) =>
			row({
				clientId: rows[i].clientId,
				topic: p.topic || rows[i].topic,
				time: p.time,
				description: p.description
			})
		);
		rows.splice(i, isBlank(rows[i]) ? 1 : 0, ...lines);
		for (const r of lines) pasted.add(r.id);
		void reorder(rows);
	}
</script>

<form
	class="card editor"
	method="POST"
	action="?day={day}&/saveDay"
	use:enhance={() =>
		async ({ update }) =>
			update({ reset: false })}
>
	<input type="hidden" name="day" value={day} />
	<div class="bar">
		<a class="button secondary" href="?day={addDays(day, -1)}" aria-label="Vortag">‹</a>
		<input
			class="date"
			type="date"
			value={day}
			aria-label="Tag"
			onchange={(e) => e.currentTarget.value && goto(`?day=${e.currentTarget.value}`)}
		/>
		<a class="button secondary" href="?day={addDays(day, 1)}" aria-label="Folgetag">›</a>
		<strong>{formatWeekday(day)}</strong>
		{#if day !== today}<a href="?day={today}">Heute</a>{/if}
		<span class="spacer"></span>
		{#if copyFrom.length}
			<button type="button" class="secondary" onclick={copyPrevious}>
				Von {formatWeekday(copyFrom[0].day)}
				{formatDay(copyFrom[0].day)} übernehmen
			</button>
		{/if}
		{#if canSuggest}
			<button
				type="button"
				class="secondary"
				disabled={sync.loading}
				title="Alle Tage ab dem letzten mit Einträgen bis heute, früher ab diesem Tag"
				onclick={() => sync.load(day)}
			>
				{sync.loading ? 'GitLab wird abgefragt …' : 'GitLab abgleichen'}
			</button>
		{/if}
	</div>

	{#if sync.problem}<p class="error">{sync.problem}</p>{/if}
	{#if sync.notice}<p class="muted hint">{sync.notice}</p>{/if}
	{#if sync.suggestions}
		<div class="suggestions">
			{#each suggested as s (s.key)}
				<div class="suggestion">
					<span class="num">{s.start}–{s.end}</span>
					<span>{clientName(s.clientId)}{s.topic ? ` · ${s.topic}` : ''}</span>
					<details>
						<summary>{s.description || 'Ohne Titel'}</summary>
						<ul>
							{#each s.sources as line, i (i)}<li>{line}</li>{/each}
						</ul>
					</details>
					<span class="tools">
						<button type="button" class="small" onclick={() => accept(s)}>Übernehmen</button>
						<button type="button" class="secondary small" onclick={() => sync.dismiss(s)}>
							Verwerfen
						</button>
					</span>
				</div>
			{:else}
				<p class="muted">
					Keine neuen Vorschläge für diesen Tag
					{#if !otherDays.length}
						aus {sync.activities} GitLab-Aktivitäten vom {formatDay(sync.from)} bis {formatDay(
							sync.to
						)}{/if}.
				</p>
			{/each}
			{#if suggested.length > 1}
				<button type="button" class="secondary small" onclick={() => suggested.forEach(accept)}>
					Alle übernehmen
				</button>
			{/if}
			{#if otherDays.length}
				<p class="days">
					Weitere Tage:
					{#each otherDays as d (d.day)}
						<a href="?day={d.day}">
							{formatWeekday(d.day)}
							{formatDay(d.day)} · {d.count}
							{d.count === 1 ? 'Vorschlag' : 'Vorschläge'} · {formatTime(d.hours)}
						</a>
					{/each}
				</p>
			{/if}
			{#if sync.unmatched.length}
				<p class="muted hint">
					Keinem Kunden zugeordnet: {sync.unmatched.join(', ')}. Beim Kunden unter GitLab-Projekte
					eintragen, um sie einzubeziehen.
				</p>
			{/if}
		</div>
	{/if}

	{#each billed as entry (entry.id)}
		<div class="row billed">
			<span>{entry.clientName}{entry.topic ? ` · ${entry.topic}` : ''}</span>
			<span class="num">{formatTime(entry.hours)}</span>
			<span>{entry.description}</span>
			{#if entry.invoiceId}
				<a class="badge paid" href="/invoices/{entry.invoiceId}">{entry.invoiceNumber}</a>
			{:else}
				<span class="badge paid" title="Außerhalb der App abgerechnet">extern</span>
			{/if}
		</div>
	{/each}

	<div class="row labels" aria-hidden="true">
		<span>Kunde</span><span>Thema</span><span>Zeit</span><span></span><span>Tätigkeit</span>
	</div>
	{#each rows as r, i (r.id)}
		{@const duration = parseDuration(r.time)}
		{@const clash = clashes.get(r.id)}
		{#if breaks[i]}<div class="break">{formatBreak(breaks[i])}</div>{/if}
		<div
			class="row"
			class:pasted={pasted.has(r.id)}
			oninput={() => {
				pasted.delete(r.id);
				typed(i);
			}}
			onpaste={(e) => paste(e, i)}
		>
			<select name="clientId" bind:value={r.clientId} aria-label="Kunde">
				{#each clients as client (client.id)}
					<option value={String(client.id)}>{client.name}</option>
				{/each}
			</select>
			<input
				name="topic"
				bind:value={r.topic}
				list="topics-{r.clientId}"
				placeholder="Thema"
				aria-label="Thema"
			/>
			<input
				name="time"
				bind:value={r.time}
				onfocusout={settle}
				placeholder="1,5 · 9–10:30"
				aria-label="Zeit"
				aria-invalid={r.time.trim() !== '' && !duration}
				class:clash={!!clash}
				title={clash ? `Überschneidet sich mit ${clash.with.join(', ')}` : undefined}
			/>
			<span class="hours num" class:error={r.time.trim() !== '' && !duration}>
				{duration ? formatTime(duration.hours) : r.time.trim() ? '?' : ''}
			</span>
			<input
				name="description"
				bind:value={r.description}
				list="descriptions"
				placeholder={i === 0 ? 'Was hast du gemacht? Frühere Tätigkeiten werden vorgeschlagen' : ''}
				aria-label="Tätigkeit"
			/>
			<span class="tools">
				{#if clash && !clash.billed}
					<button
						type="button"
						class="secondary small"
						title="Diese Zeit behalten: überschneidende Buchungen desselben Kunden weichen aus"
						onclick={() => prevail(i)}
					>
						Vorrang
					</button>
				{/if}
				<button
					type="button"
					class="secondary small"
					title="Zeile duplizieren"
					aria-label="Zeile duplizieren"
					disabled={isBlank(r)}
					onclick={() => duplicate(i)}
				>
					⧉
				</button>
				<button
					type="button"
					class="danger small"
					title="Zeile entfernen"
					aria-label="Zeile entfernen"
					disabled={isBlank(r) && i === rows.length - 1}
					onclick={() => remove(i)}
				>
					×
				</button>
			</span>
		</div>
	{/each}

	{#each clientTopics as [clientId, list] (clientId)}
		<datalist id="topics-{clientId}">
			{#each list as t (t.topic)}<option value={t.topic}></option>{/each}
		</datalist>
	{/each}
	<datalist id="descriptions">
		{#each descriptions as d (d)}<option value={d}></option>{/each}
	</datalist>

	{#if warnings.length}
		<ul class="warnings">
			{#each warnings as warning (warning)}<li>{warning}</li>{/each}
		</ul>
	{/if}

	<div class="foot">
		<button>Tag speichern</button>
		<strong>{formatTime(hours)}</strong>
		{#if problem}
			<span class="error">{problem}</span>
		{:else if saved}
			<span class="muted">Gespeichert.</span>
		{:else if pasted.size}
			<span class="muted hint" aria-live="polite">
				{pasted.size === 1 ? '1 Zeile eingefügt' : `${pasted.size} Zeilen eingefügt`} und nach Zeit einsortiert,
				hervorgehoben bis zur Änderung.
			</span>
		{:else}
			<span class="muted hint">
				Zeit als 1,5 · 1:30 · 90m · 9–10:30, auf Viertelstunden gerundet. Zeilen aus der Tabelle
				lassen sich einfügen.
			</span>
		{/if}
	</div>
</form>

<style>
	.suggestions {
		margin-bottom: 0.75rem;
		padding: 0.5rem 0.9rem;
		border: 1px dashed var(--line);
		border-radius: 8px;
	}
	.suggestion {
		display: grid;
		grid-template-columns: 7.5rem minmax(8rem, 1.2fr) minmax(12rem, 4fr) auto;
		gap: 0.5rem;
		align-items: start;
		padding: 0.3rem 0;
		color: var(--muted);
	}
	.suggestion summary {
		cursor: pointer;
		color: var(--text);
	}
	.suggestion ul {
		margin: 0.25rem 0 0;
		padding-left: 1.1rem;
		font-size: 0.8rem;
	}
	.days {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.9rem;
		margin: 0.4rem 0 0;
	}
	.suggestions .hint {
		margin: 0.4rem 0 0;
	}
	.warnings {
		margin: 0.75rem 0 0;
		padding: 0.5rem 0.9rem 0.5rem 1.9rem;
		background: var(--warn-soft);
		color: var(--warn);
		border-radius: 8px;
	}
	.bar {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}
	.date {
		width: auto;
	}
	.spacer {
		flex: 1;
	}
	.row {
		display: grid;
		/* The tools column keeps one width, with or without Vorrang, so every row lines up */
		grid-template-columns:
			minmax(8rem, 1.2fr) minmax(7rem, 1fr) 7.5rem 3.5rem minmax(12rem, 4fr)
			8.5rem;
		gap: 0.5rem;
		align-items: center;
		padding: 0.2rem 0;
	}
	/* Background reaching past the row without moving it */
	.pasted {
		background: var(--accent-soft);
		box-shadow: 0 0 0 0.3rem var(--accent-soft);
		border-radius: 4px;
	}
	.break {
		margin: 0.15rem 0;
		padding: 0.1rem 0.5rem;
		font-size: 0.8rem;
		color: var(--muted);
		border-radius: 4px;
		background: repeating-linear-gradient(-45deg, transparent 0 6px, var(--line) 6px 7px);
	}
	.labels {
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--muted);
		font-weight: 600;
	}
	.billed {
		grid-template-columns: minmax(8rem, 2.2fr) 11rem minmax(12rem, 4fr) auto;
		color: var(--muted);
		border-bottom: 1px solid var(--line);
		margin-bottom: 0.4rem;
	}
	.hours {
		font-size: 0.85rem;
		color: var(--muted);
	}
	.hours.error {
		color: var(--bad);
	}
	[aria-invalid='true'] {
		border-color: var(--bad);
	}
	.clash {
		border-color: var(--bad);
		background: var(--bad-soft);
	}
	.tools {
		display: flex;
		justify-content: flex-end;
		gap: 0.25rem;
	}
	.small {
		padding: 0.2rem 0.5rem;
	}
	button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.foot {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-top: 0.75rem;
	}
	.hint {
		font-size: 0.85rem;
	}
	@media (max-width: 52rem) {
		.labels {
			display: none;
		}
		.row,
		.billed {
			grid-template-columns: 1fr 1fr;
			padding: 0.6rem 0;
			border-bottom: 1px solid var(--line);
		}
		.row > input[name='description'] {
			grid-column: 1 / -1;
		}
		.row > .tools {
			grid-column: 2;
		}
		.hours {
			text-align: left;
		}
	}
</style>
