<script lang="ts">
	import { enhance } from '$app/forms';
	import BankChoice from '#lib/components/BankChoice.svelte';
	import { COUNTRIES } from '#lib/countries.ts';
	import { formatDay } from '#lib/days.ts';
	import { formatEuro } from '#lib/money.ts';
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
		Anschrift (ohne Name und Ort, Straße als letzte Zeile)
		<textarea name="address" rows="2" required>{client?.address ?? ''}</textarea>
	</label>
	<div class="fields address">
		<label>PLZ <input name="postcode" value={client?.postcode ?? ''} required /></label>
		<label>Ort <input name="city" value={client?.city ?? ''} required /></label>
		<label>
			Land
			<select name="country">
				{#each COUNTRIES as { code, name } (code)}
					<option value={code} selected={(client?.country ?? 'DE') === code}>{name}</option>
				{/each}
			</select>
		</label>
	</div>

	<h2>XRechnung</h2>
	<div class="fields">
		<label>E-Mail <input name="email" type="email" value={client?.email ?? ''} /></label>
		<label>
			Leitweg-ID oder Referenz
			<input
				name="buyerReference"
				value={client?.buyerReference ?? ''}
				placeholder="Kundennummer"
			/>
		</label>
	</div>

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
	<label class="inline">
		<input type="checkbox" name="timesheetTimes" checked={client?.timesheetTimes ?? false} />
		Uhrzeiten im Tätigkeitsnachweis (Beginn und Ende, wo erfasst)
	</label>

	<h2>GitLab-Projekte</h2>
	<label class="address">
		Pfade, deren Aktivität als Zeitvorschlag für diesen Kunden erscheint, einer pro Zeile; ein Pfad
		gilt auch für alles darunter. Das Thema kommt aus den Titeln, wenn sie eines der Themen des
		Kunden nennen, sonst ist es sein meistgenutztes.
		<textarea name="repos" rows="3" placeholder={'gruppe\nandere-gruppe/projekt'}
			>{client?.repos ?? ''}</textarea
		>
	</label>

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

{#if client && data.rateChanges}
	<h2>Stundensatz-Verlauf</h2>
	<div class="card rates">
		<p class="muted">
			Ändert sich der Satz ab einem Tag, gilt für Stunden davor weiter der bisherige; die Auswertung
			rechnet jede Stunde zum Satz ihres Tages.
		</p>
		{#if data.rateChanges.length}
			<table>
				<thead>
					<tr><th>Ab</th><th class="num">Bisher</th><th class="num">Neu</th><th></th></tr>
				</thead>
				<tbody>
					{#each data.rateChanges as change (change.changedOn)}
						<tr>
							<td>{formatDay(change.changedOn)}</td>
							<td class="num">{formatEuro(change.rateBefore)}</td>
							<td class="num">{change.rate === null ? '–' : formatEuro(change.rate)}</td>
							<td class="num">
								<form method="POST" action="?/deleteRate" use:enhance>
									<input type="hidden" name="changedOn" value={change.changedOn} />
									<button class="danger small" aria-label="Änderung löschen">×</button>
								</form>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
		<form class="row" method="POST" action="?/changeRate" use:enhance>
			<label>Ab <input name="changedOn" type="date" required /></label>
			<label>
				Neuer Satz (€)
				<input name="rate" inputmode="decimal" required />
			</label>
			<label>
				Bisher (€)
				<input name="rateBefore" inputmode="decimal" value={de(client.hourlyRate)} required />
			</label>
			<button class="secondary">Satz ändern</button>
		</form>
		{#if form && 'rateProblem' in form}<p class="error">{form.rateProblem}</p>{/if}
	</div>
{/if}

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
	.rates > p {
		margin: 0 0 0.75rem;
	}
	.rates table {
		margin-bottom: 0.75rem;
	}
	.rates .row label {
		width: 9.5rem;
	}
	.small {
		padding: 0.1rem 0.5rem;
	}
	.billed .row,
	.rates .row {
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
