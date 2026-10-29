<script lang="ts">
	import { formatDay, formatMonth } from '#lib/days.ts';
	import { formatTime } from '#lib/duration.ts';
	import { formatEuro } from '#lib/money.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const openSum = $derived(
		data.open.reduce((sum, i) => sum + i.gross, 0) +
			data.openBookings.reduce((sum, r) => sum + r.amount, 0)
	);
	const openCount = $derived(data.open.length + data.openBookings.length);
</script>

<h1>Übersicht</h1>

<div class="tiles">
	<div class="card tile">
		<span class="muted">Offen</span>
		<strong>{formatEuro(openSum)}</strong>
		<span class="muted small">{openCount} Rechnungen</span>
	</div>
	<div class="card tile">
		<span class="muted">Abgerechnet {data.year}</span>
		<strong>{formatEuro(data.billed)}</strong>
	</div>
	<div class="card tile">
		<span class="muted">Eingegangen {data.year}</span>
		<strong>{formatEuro(data.received)}</strong>
	</div>
</div>

<h2>Offene Rechnungen</h2>
{#if openCount}
	<div class="card table-wrap">
		<table>
			<tbody>
				{#each data.open as invoice (invoice.id)}
					<tr>
						<td><a href="/invoices/{invoice.id}">{invoice.number}</a></td>
						<td>{invoice.clientName}</td>
						<td>
							fällig {formatDay(invoice.due)}
							{#if invoice.due < data.today}<span class="badge overdue">Überfällig</span>{/if}
						</td>
						<td class="num">{formatEuro(invoice.gross)}</td>
					</tr>
				{/each}
				{#each data.openBookings as r (r.key)}
					<tr>
						<td><a href="/accounting?year={r.sentOn!.slice(0, 4)}">{r.description}</a></td>
						<td>{r.clientName ?? ''}</td>
						<td>gestellt {formatDay(r.sentOn!)}</td>
						<td class="num">{formatEuro(r.amount)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p class="muted">Alles bezahlt.</p>
{/if}

{#if data.drafts.length}
	<h2>Entwürfe</h2>
	<div class="card table-wrap">
		<table>
			<tbody>
				{#each data.drafts as invoice (invoice.id)}
					<tr>
						<td><a href="/invoices/{invoice.id}">Entwurf vom {formatDay(invoice.date)}</a></td>
						<td>{invoice.clientName}</td>
						<td class="num">{formatEuro(invoice.gross)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<h2>{data.year} nach Monaten</h2>
<div class="card table-wrap">
	<table>
		<thead>
			<tr><th>Monat</th><th class="num">Abgerechnet</th><th class="num">Eingegangen</th></tr>
		</thead>
		<tbody>
			{#each data.months.toReversed() as m (m.month)}
				<tr>
					<td>{formatMonth(m.month)}</td>
					<td class="num" class:muted={!m.billed}>{formatEuro(m.billed)}</td>
					<td class="num" class:muted={!m.received}>{formatEuro(m.received)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

{#if data.pastYears.length}
	<h2>Vorjahre</h2>
	<div class="card table-wrap">
		<table>
			<thead>
				<tr><th>Jahr</th><th class="num">Abgerechnet</th><th class="num">Eingegangen</th></tr>
			</thead>
			<tbody>
				{#each data.pastYears as y (y.year)}
					<tr>
						<td><a href="/accounting?year={y.year}">{y.year}</a></td>
						<td class="num" class:muted={!y.billed}>{formatEuro(y.billed)}</td>
						<td class="num" class:muted={!y.received}>{formatEuro(y.received)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<h2>Noch nicht abgerechnete Stunden</h2>
{#if data.unbilled.length}
	<div class="card table-wrap">
		<table>
			<tbody>
				{#each data.unbilled as row (row.clientId)}
					<tr>
						<td>{row.clientName}</td>
						<td class="num">{formatTime(row.hours)}</td>
						<td class="num">{row.value === null ? '–' : formatEuro(row.value)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p class="muted">Keine.</p>
{/if}

<style>
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: 1rem;
	}
	.tile {
		display: grid;
		gap: 0.2rem;
	}
	.tile strong {
		font-size: 1.5rem;
	}
	.small {
		font-size: 0.8rem;
	}
	tr:last-child td {
		border-bottom: none;
	}
</style>
