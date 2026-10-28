<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { addDays, formatDay, formatWeekday } from '#lib/days.ts';
	import { formatDuration, parseDuration, parsePastedRows } from '#lib/duration.ts';
	import { formatHours } from '#lib/money.ts';
	import { dayWarnings } from '#lib/worktime.ts';
	import type { Client } from '#lib/server/clients.ts';
	import type { TimeEntry } from '#lib/server/time.ts';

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
		saved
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
		withBlank((submitted ?? entries.filter((e) => !locked(e)).map(fromEntry)).map(row))
	);

	function withBlank(list: Row[]): Row[] {
		const last = list.at(-1);
		return last && isBlank(last) ? list : [...list, blank(last)];
	}

	/** Every block of the day as typed so far, billed ones included */
	const spans = $derived([
		...billed,
		...rows.map((r) => parseDuration(r.time)).filter((d) => d !== null)
	]);
	const hours = $derived(spans.reduce((sum, s) => sum + s.hours, 0));
	const warnings = $derived(dayWarnings(spans));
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

	function copyPrevious() {
		rows = withBlank([
			...rows.filter((r) => !isBlank(r)),
			...copyFrom.map((e) => row(fromEntry(e)))
		]);
	}

	/** Lines copied from a spreadsheet become rows, starting at the one pasted into */
	function paste(event: ClipboardEvent, i: number) {
		const text = event.clipboardData?.getData('text/plain') ?? '';
		if (!/[\t\n]/.test(text.trim())) return;
		event.preventDefault();
		const pasted = parsePastedRows(text).map((p) =>
			row({
				clientId: rows[i].clientId,
				topic: p.topic || rows[i].topic,
				time: p.time,
				description: p.description
			})
		);
		rows.splice(i, isBlank(rows[i]) ? 1 : 0, ...pasted);
		rows = withBlank(rows);
	}
</script>

<form
	class="card editor"
	method="POST"
	action="?/saveDay"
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
	</div>

	{#each billed as entry (entry.id)}
		<div class="row billed">
			<span>{entry.clientName}{entry.topic ? ` · ${entry.topic}` : ''}</span>
			<span class="num">{formatHours(entry.hours)} h</span>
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
		<div class="row" oninput={() => typed(i)} onpaste={(e) => paste(e, i)}>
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
				placeholder="1,5 · 9–10:30"
				aria-label="Zeit"
				aria-invalid={r.time.trim() !== '' && !duration}
			/>
			<span class="hours num" class:error={r.time.trim() !== '' && !duration}>
				{duration ? `${formatHours(duration.hours)} h` : r.time.trim() ? '?' : ''}
			</span>
			<input
				name="description"
				bind:value={r.description}
				list="descriptions"
				placeholder={i === 0 ? 'Was hast du gemacht? Frühere Tätigkeiten werden vorgeschlagen' : ''}
				aria-label="Tätigkeit"
			/>
			<span class="tools">
				<button
					type="button"
					class="secondary small"
					title="Zeile duplizieren"
					aria-label="Zeile duplizieren"
					disabled={isBlank(r)}
					onclick={() => duplicate(i)}>⧉</button
				>
				<button
					type="button"
					class="danger small"
					title="Zeile entfernen"
					aria-label="Zeile entfernen"
					disabled={isBlank(r) && i === rows.length - 1}
					onclick={() => remove(i)}>×</button
				>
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
		<strong>{formatHours(hours)} h</strong>
		{#if problem}
			<span class="error">{problem}</span>
		{:else if saved}
			<span class="muted">Gespeichert.</span>
		{:else}
			<span class="muted hint">
				Zeit als 1,5 · 1:30 · 90m · 9–10:30, auf Viertelstunden gerundet. Zeilen aus der Tabelle
				lassen sich einfügen.
			</span>
		{/if}
	</div>
</form>

<style>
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
		grid-template-columns:
			minmax(8rem, 1.2fr) minmax(7rem, 1fr) 7.5rem 3.5rem minmax(12rem, 4fr)
			auto;
		gap: 0.5rem;
		align-items: center;
		padding: 0.2rem 0;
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
	.tools {
		display: flex;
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
		.hours {
			text-align: left;
		}
	}
</style>
