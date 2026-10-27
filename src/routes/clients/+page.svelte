<script lang="ts">
	import { TAX_LABELS } from '#lib/invoice.ts';
	import { formatEuro } from '#lib/money.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<div class="head">
	<h1>Kunden</h1>
	<a class="button" href="/clients/new">Neuer Kunde</a>
</div>

{#if data.clients.length}
	<div class="card table-wrap">
		<table>
			<thead>
				<tr><th>Nr.</th><th>Name</th><th>Steuer</th><th class="num">Stundensatz</th></tr>
			</thead>
			<tbody>
				{#each data.clients as client (client.id)}
					<tr class:archived={client.archived}>
						<td>{client.number}</td>
						<td>
							<a href="/clients/{client.id}">{client.name}</a>
							{#if client.archived}<span class="muted"> · archiviert</span>{/if}
						</td>
						<td class="muted">{TAX_LABELS[client.tax]}</td>
						<td class="num">{client.hourlyRate ? formatEuro(client.hourlyRate) : '–'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p class="card muted">Noch keine Kunden.</p>
{/if}

<style>
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		margin-bottom: 1rem;
	}
	.head h1 {
		margin: 0;
	}
	.archived {
		opacity: 0.6;
	}
</style>
