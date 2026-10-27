<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDay, formatMonth } from '#lib/days.ts';
	import { formatHours } from '#lib/money.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const byClient = $derived.by(() => {
		const sums = new Map<string, number>();
		for (const e of data.entries) sums.set(e.clientName, (sums.get(e.clientName) ?? 0) + e.hours);
		return [...sums];
	});
	const total = $derived(data.entries.reduce((sum, e) => sum + e.hours, 0));
	const defaultDay = $derived(
		form?.day ?? (data.today.startsWith(data.month) ? data.today : `${data.month}-01`)
	);
	let description = $state<HTMLInputElement>();
</script>

<div class="head">
	<h1>Zeiten</h1>
	<div class="months">
		<a class="button secondary" href="?month={data.previous}" aria-label="Vormonat">‹</a>
		<strong>{formatMonth(data.month)}</strong>
		<a class="button secondary" href="?month={data.next}" aria-label="Folgemonat">›</a>
	</div>
</div>

{#if data.clients.length}
	<form
		class="card add"
		method="POST"
		action="?/add"
		use:enhance={() =>
			async ({ update, result }) => {
				await update({ reset: false });
				if (result.type === 'success' && description) {
					description.value = '';
					description.form!.querySelector<HTMLInputElement>('[name=hours]')!.value = '';
					description.focus();
				}
			}}
	>
		<label>
			Kunde
			<select name="clientId" required>
				{#each data.clients as client (client.id)}
					<option value={client.id} selected={form?.clientId === client.id}>{client.name}</option>
				{/each}
			</select>
		</label>
		<label>Tag <input name="day" type="date" value={defaultDay} required /></label>
		<label>
			Stunden <input name="hours" inputmode="decimal" placeholder="z. B. 7,5" required />
		</label>
		<label class="what">
			Tätigkeit
			<input name="description" bind:this={description} required />
		</label>
		<button>Erfassen</button>
	</form>
	{#if form?.problem}<p class="error">{form.problem}</p>{/if}
{:else}
	<p class="card muted"><a href="/clients/new">Lege zuerst einen Kunden an.</a></p>
{/if}

{#if data.entries.length}
	<div class="card table-wrap list">
		<table>
			<thead>
				<tr><th>Tag</th><th>Kunde</th><th>Tätigkeit</th><th class="num">Std.</th><th></th></tr>
			</thead>
			<tbody>
				{#each data.entries as entry (entry.id)}
					<tr>
						<td class="nowrap">{formatDay(entry.day)}</td>
						<td>{entry.clientName}</td>
						<td>{entry.description}</td>
						<td class="num">{formatHours(entry.hours)}</td>
						<td class="num">
							{#if entry.invoiceId}
								<a class="badge paid" href="/invoices/{entry.invoiceId}">{entry.invoiceNumber}</a>
							{:else}
								<form method="POST" action="?/delete" use:enhance>
									<input type="hidden" name="id" value={entry.id} />
									<button class="danger small" aria-label="Löschen">×</button>
								</form>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
			<tfoot>
				{#each byClient as [name, hours] (name)}
					<tr class="muted"
						><td></td><td colspan="2">{name}</td><td class="num">{formatHours(hours)}</td><td
						></td></tr
					>
				{/each}
				<tr>
					<td></td><td colspan="2"><strong>Summe</strong></td>
					<td class="num"><strong>{formatHours(total)}</strong></td><td></td>
				</tr>
			</tfoot>
		</table>
	</div>
{:else}
	<p class="muted">Keine Zeiten in diesem Monat.</p>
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
	.months {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	.months strong {
		min-width: 9rem;
		text-align: center;
	}
	.add {
		display: grid;
		grid-template-columns: minmax(9rem, 1fr) 10rem 6rem minmax(12rem, 3fr) auto;
		gap: 0.75rem;
		align-items: end;
	}
	@media (max-width: 52rem) {
		.add {
			grid-template-columns: 1fr 1fr;
		}
		.what {
			grid-column: 1 / -1;
		}
	}
	.list {
		margin-top: 1.25rem;
	}
	.nowrap {
		white-space: nowrap;
	}
	.small {
		padding: 0 0.5rem;
	}
	tfoot td {
		border-bottom: none;
	}
</style>
