<script lang="ts">
	import TimeTabs from '#lib/components/TimeTabs.svelte';
	import { formatDay, formatMonth, formatWeekday } from '#lib/days.ts';
	import { formatTime } from '#lib/duration.ts';
	import { formatEuro } from '#lib/money.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const s = $derived(data.stats);
	const searching = $derived(s.query !== '');
	const percent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 1 });
	const share = (part: number, whole: number) => (whole ? percent.format(part / whole) : '–');
	const shortDay = (day: string) => formatDay(day).slice(0, 6);
	const submit = (e: Event) => (e.currentTarget as HTMLSelectElement).form!.requestSubmit();
</script>

<div class="head">
	<h1>Zeiten</h1>
	<TimeTabs />
</div>

<form class="card filters" data-sveltekit-keepfocus data-sveltekit-replacestate>
	<label>
		Jahr
		<select name="year" value={data.year} onchange={submit}>
			{#each data.years as year (year)}<option value={year}>{year}</option>{/each}
			<option value="all">Alle Jahre</option>
		</select>
	</label>
	<label>
		Kunde
		<select name="client" value={data.clientId ? String(data.clientId) : ''} onchange={submit}>
			<option value="">Alle Kunden</option>
			{#each data.clients as client (client.id)}
				<option value={String(client.id)}>{client.name}</option>
			{/each}
		</select>
	</label>
	<label class="search">
		Suchbegriff
		<input name="q" type="search" value={s.query} placeholder="z. B. Renovate, Sync-Report" />
	</label>
	<button>Suchen</button>
</form>

<div class="tiles">
	<div class="card tile"><span>Stunden</span><strong>{formatTime(s.hours)}</strong></div>
	<div class="card tile"><span>Arbeitstage</span><strong>{s.days}</strong></div>
	<div class="card tile"><span>Ø pro Tag</span><strong>{formatTime(s.perDay)}</strong></div>
	<div class="card tile">
		<span>Ø pro Woche</span><strong>{formatTime(s.perWeek)}</strong><small>Ø Tag × 5</small>
	</div>
	<div class="card tile">
		<span>Wert</span><strong>{formatEuro(s.value)}</strong><small>zum Stundensatz</small>
	</div>
	{#if searching}
		<div class="card tile hit">
			<span>„{s.query}“</span><strong>{formatTime(s.hitHours)}</strong>
			<small>{share(s.hitHours, s.hours)} · {s.hits.length} Einträge</small>
		</div>
	{/if}
</div>

{#if s.hours}
	<div class="split">
		<section>
			<h2>Monate</h2>
			<div class="card table-wrap">
				<table>
					<thead>
						<tr>
							<th>Monat</th><th class="num">Tage</th><th class="num">Dauer</th>
							<th class="num">Ø/Tag</th><th class="num">Wert</th>
							{#if searching}<th class="num">Treffer</th>{/if}
						</tr>
					</thead>
					<tbody>
						{#each s.months as m (m.key)}
							<tr>
								<td><a href="/time?month={m.key}">{formatMonth(m.key)}</a></td>
								<td class="num">{m.days}</td>
								<td class="num">{formatTime(m.hours)}</td>
								<td class="num">{formatTime(m.hours / m.days)}</td>
								<td class="num">{formatEuro(m.value)}</td>
								{#if searching}
									<td class="num">{formatTime(m.hitHours)} · {share(m.hitHours, m.hours)}</td>
								{/if}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
		<section>
			<h2>Kunden und Themen</h2>
			<div class="card table-wrap">
				<table>
					<thead>
						<tr><th>Kunde · Thema</th><th class="num">Dauer</th><th class="num">Anteil</th></tr>
					</thead>
					<tbody>
						{#each s.groups as g (g.key)}
							<tr>
								<td
									>{g.clientName}{#if g.topic}<span class="muted">{` · ${g.topic}`}</span>{/if}</td
								>
								<td class="num">{formatTime(g.hours)}</td>
								<td class="num">{share(g.hours, s.hours)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	</div>

	{#if searching}
		<h2>Einträge zu „{s.query}“</h2>
		{#if s.hits.length}
			<div class="card table-wrap">
				<table>
					<thead>
						<tr><th>Tag</th><th>Kunde · Thema</th><th>Tätigkeit</th><th class="num">Dauer</th></tr>
					</thead>
					<tbody>
						{#each s.hits as hit, i (i)}
							<tr>
								<td class="nowrap">
									<a href="/time?day={hit.day}">{formatWeekday(hit.day)} {formatDay(hit.day)}</a>
								</td>
								<td
									>{hit.clientName}{#if hit.topic}<span class="muted">{` · ${hit.topic}`}</span
										>{/if}</td
								>
								<td>{hit.description}</td>
								<td class="num">{formatTime(hit.hours)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p class="muted">Nichts gefunden.</p>
		{/if}
	{/if}

	<h2>Kalenderwochen</h2>
	<div class="card table-wrap">
		<table>
			<thead>
				<tr>
					<th>KW</th><th>Zeitraum</th><th class="num">Tage</th><th class="num">Dauer</th>
					<th class="num">Ø/Tag</th>
					{#if searching}<th class="num">Treffer</th><th class="num">Anteil</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each s.weeks.toReversed() as w (w.key)}
					<tr>
						<td>KW {w.key.slice(-2)}{data.year === 'all' ? ` ${w.key.slice(0, 4)}` : ''}</td>
						<td class="nowrap">
							<a href="/time?day={w.from}">{shortDay(w.from)}–{shortDay(w.to)}</a>
						</td>
						<td class="num">{w.days}</td>
						<td class="num">{formatTime(w.hours)}</td>
						<td class="num">{formatTime(w.hours / w.days)}</td>
						{#if searching}
							<td class="num">{formatTime(w.hitHours)}</td>
							<td class="num">{share(w.hitHours, w.hours)}</td>
						{/if}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p class="muted">Keine Zeiten in diesem Zeitraum.</p>
{/if}

<style>
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-bottom: 1rem;
	}
	.head h1 {
		margin: 0;
	}
	.filters {
		display: grid;
		grid-template-columns: 8rem minmax(10rem, 1fr) minmax(12rem, 2fr) auto;
		gap: 0.75rem;
		align-items: end;
	}
	@media (max-width: 52rem) {
		.filters {
			grid-template-columns: 1fr 1fr;
		}
		.search {
			grid-column: 1 / -1;
		}
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
		gap: 0.75rem;
		margin-top: 1rem;
	}
	.tile {
		display: grid;
		gap: 0.15rem;
		padding: 0.8rem 1rem;
	}
	.tile span,
	.tile small {
		color: var(--muted);
		font-size: 0.8rem;
	}
	.tile span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.tile strong {
		font-size: 1.3rem;
	}
	.tile.hit {
		background: var(--accent-soft);
		border-color: transparent;
	}
	.split {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr));
		gap: 0 1.25rem;
	}
	.nowrap {
		white-space: nowrap;
	}
</style>
