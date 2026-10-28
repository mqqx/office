<script lang="ts">
	import { formatDay } from '#lib/days.ts';
	import { formatTime } from '#lib/duration.ts';
	import { formatEuro } from '#lib/money.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const openSum = $derived(data.open.reduce((sum, i) => sum + i.gross, 0));
</script>

<h1>Übersicht</h1>

<div class="tiles">
	<div class="card tile">
		<span class="muted">Offen</span>
		<strong>{formatEuro(openSum)}</strong>
		<span class="muted small">{data.open.length} Rechnungen</span>
	</div>
	<div class="card tile">
		<span class="muted">Abgerechnet {data.year} (netto)</span>
		<strong>{formatEuro(data.billedNet)}</strong>
	</div>
	<div class="card tile">
		<span class="muted">Eingegangen {data.year}</span>
		<strong>{formatEuro(data.paidGross)}</strong>
	</div>
</div>

<h2>Offene Rechnungen</h2>
{#if data.open.length}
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

<h2>Noch nicht abgerechnete Stunden</h2>
{#if data.unbilled.length}
	<div class="card table-wrap">
		<table>
			<tbody>
				{#each data.unbilled as row (row.clientId)}
					<tr>
						<td>{row.clientName}</td>
						<td class="num">{formatTime(row.hours)}</td>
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
