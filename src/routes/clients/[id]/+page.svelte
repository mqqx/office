<script lang="ts">
	import { enhance } from '$app/forms';
	import BankChoice from '#lib/components/BankChoice.svelte';
	import { formatDay } from '#lib/days.ts';
	import { TAX_LABELS, TAXES } from '#lib/invoice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const client = $derived(data.client);
	const de = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));
</script>

<h1>{client ? client.name : 'Neuer Kunde'}</h1>

<form class="card" method="POST" action="?/save" use:enhance>
	<div class="fields">
		<label>Kundennummer <input name="number" value={data.suggestedNumber} required /></label>
		<label>Name <input name="name" value={client?.name ?? ''} required /></label>
		<label>USt-IdNr. <input name="vatId" value={client?.vatId ?? ''} placeholder="DE…" /></label>
	</div>
	<label class="address">
		Anschrift (ohne Name, eine Zeile pro Zeile)
		<textarea name="address" rows="3" required>{client?.address ?? ''}</textarea>
	</label>

	<h2>Abrechnung</h2>
	<div class="fields">
		<label>
			Stundensatz (€)
			<input name="hourlyRate" value={de(client?.hourlyRate)} inputmode="decimal" />
		</label>
		<label>
			Umsatzsteuer
			<select name="tax">
				{#each TAXES as tax (tax)}
					<option value={tax} selected={(client?.tax ?? 'reverse-charge') === tax}>
						{TAX_LABELS[tax]}
					</option>
				{/each}
			</select>
		</label>
		<label>
			Steuersatz (%)
			<input name="vatRate" value={de(client?.vatRate ?? 19)} inputmode="decimal" />
		</label>
		<label>
			Zahlungsziel (Tage)
			<input name="dueDays" type="number" min="0" value={client?.dueDays ?? 14} />
		</label>
	</div>
	<BankChoice banks={data.banks} selection={client?.banks ?? null} />
	<p class="muted hint">Vorauswahl für neue Rechnungen; pro Rechnung lässt sie sich noch ändern.</p>

	{#if client}
		<label class="inline archive">
			<input type="checkbox" name="archived" checked={client.archived} /> Archiviert (nicht mehr in Auswahllisten)
		</label>
	{/if}

	{#if form?.problem}<p class="error">{form.problem}</p>{/if}
	<div class="actions">
		<button>Speichern</button>
		<a class="button secondary" href="/clients">Abbrechen</a>
	</div>
</form>

{#if client}
	<h2>Schon abgerechnet</h2>
	<form class="card billed" method="POST" action="?/billedOutside" use:enhance>
		<p class="muted">
			Stunden, die außerhalb der App abgerechnet wurden, etwa vor ihrer Einführung: Sie zählen dann
			als abgerechnet und landen auf keiner neuen Rechnung.
		</p>
		<div class="row">
			<label>Bis einschließlich <input name="through" type="date" required /></label>
			<button class="secondary">Als abgerechnet markieren</button>
		</div>
		{#if form?.through}
			<p class="muted">{form.marked} Einträge bis {formatDay(form.through)} markiert.</p>
		{:else if form && 'billedProblem' in form}
			<p class="error">{form.billedProblem}</p>
		{/if}
	</form>
{/if}

<style>
	.billed p {
		margin: 0 0 0.75rem;
	}
	.billed .row {
		display: flex;
		align-items: end;
		gap: 0.75rem;
		flex-wrap: wrap;
	}
	form {
		max-width: 52rem;
	}
	.hint {
		font-size: 0.8rem;
		margin: 0.35rem 0 0;
	}
	.address,
	.archive {
		margin-top: 0.85rem;
	}
</style>
