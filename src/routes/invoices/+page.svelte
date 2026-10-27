<script lang="ts">
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import { formatDay } from '#lib/days.ts';
	import { formatEuro } from '#lib/money.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<div class="head">
	<h1>Rechnungen</h1>
	{#if data.clients.length}
		<form method="POST" action="?/create" class="create">
			<select name="clientId" aria-label="Kunde">
				{#each data.clients as client (client.id)}
					<option value={client.id}>{client.name}</option>
				{/each}
			</select>
			<button>Neue Rechnung</button>
		</form>
	{/if}
</div>
{#if form?.problem}<p class="error">{form.problem}</p>{/if}

{#if data.invoices.length}
	<div class="card table-wrap">
		<table>
			<thead>
				<tr>
					<th>Nr.</th><th>Datum</th><th>Kunde</th><th>Status</th><th class="num">Betrag</th>
				</tr>
			</thead>
			<tbody>
				{#each data.invoices as invoice (invoice.id)}
					<tr>
						<td><a href="/invoices/{invoice.id}">{invoice.number ?? 'Entwurf'}</a></td>
						<td>{formatDay(invoice.date)}</td>
						<td>{invoice.clientName}</td>
						<td>
							<StatusBadge
								status={invoice.status}
								overdue={invoice.status === 'issued' && invoice.due < data.today}
							/>
						</td>
						<td class="num">{formatEuro(invoice.gross)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p class="card muted">Noch keine Rechnungen.</p>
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
	.create {
		display: flex;
		gap: 0.5rem;
	}
	.create select {
		width: auto;
	}
</style>
