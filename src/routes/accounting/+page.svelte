<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDay, formatMonth } from '#lib/days.ts';
	import { formatEuro, formatHours } from '#lib/money.ts';
	import type { LedgerRow } from '#lib/server/accounting.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const days = (r: LedgerRow) =>
		r.sentOn && r.bookedOn
			? Math.round((Date.parse(r.bookedOn) - Date.parse(r.sentOn)) / 86_400_000)
			: null;
	const invoices = $derived(data.rows.filter((r) => r.kind === 'income').toReversed());
	const expenses = $derived(data.rows.filter((r) => r.kind === 'expense').toReversed());
	const income = $derived(invoices.reduce((s, r) => s + r.amount, 0));
	const spent = $derived(expenses.reduce((s, r) => s + r.amount, 0));
	const openSum = $derived(data.open.reduce((s, r) => s + r.amount, 0));
	const paid = $derived(invoices.map(days).filter((d) => d !== null));
	const avgDays = $derived(paid.length ? paid.reduce((s, d) => s + d, 0) / paid.length : null);
	const unbilled = (r: LedgerRow) =>
		r.tracked !== null && r.hours !== null ? r.tracked - r.hours : 0;

	let kind = $state<'income' | 'expense'>('income');
	const submit = (e: Event) => (e.currentTarget as HTMLSelectElement).form!.requestSubmit();
</script>

<div class="head">
	<h1>Buchhaltung</h1>
	<form data-sveltekit-replacestate>
		<select name="year" value={data.year} onchange={submit} aria-label="Jahr">
			{#each data.years as y (y.year)}<option value={y.year}>{y.year}</option>{/each}
			<option value="all">Alle Jahre</option>
		</select>
	</form>
</div>

<div class="tiles">
	<div class="card tile"><span>Einnahmen</span><strong>{formatEuro(income)}</strong></div>
	<div class="card tile"><span>Ausgaben</span><strong>{formatEuro(spent)}</strong></div>
	<div class="card tile"><span>Saldo</span><strong>{formatEuro(income + spent)}</strong></div>
	<div class="card tile">
		<span>Offen</span><strong>{formatEuro(openSum)}</strong>
		<small>{data.open.length} Rechnungen</small>
	</div>
	<div class="card tile">
		<span>Ø bis Zahlungseingang</span>
		<strong>{avgDays === null ? '–' : `${formatHours(Math.round(avgDays))} Tage`}</strong>
	</div>
</div>

<h2>Rechnungen</h2>
{#if invoices.length}
	<div class="card table-wrap">
		<table>
			<thead>
				<tr>
					<th>Rechnung</th><th>Gestellt</th><th>Bezahlt</th><th class="num">Tage</th>
					<th class="num">Std.</th><th class="num">Erfasst</th><th class="num">Betrag</th><th></th>
				</tr>
			</thead>
			<tbody>
				{#each invoices as r (r.key)}
					<tr>
						<td>
							{#if r.source === 'invoice'}
								<a href="/invoices/{r.id}">{r.description}</a>
							{:else}
								{r.description}
							{/if}
						</td>
						<td class="nowrap">{r.sentOn ? formatDay(r.sentOn) : ''}</td>
						<td class="nowrap">
							{#if r.bookedOn}
								{formatDay(r.bookedOn)}
							{:else if r.source === 'booking'}
								<form class="inline" method="POST" action="?/booked" use:enhance>
									<input type="hidden" name="id" value={r.id} />
									<input name="bookedOn" type="date" value={data.today} aria-label="Bezahlt am" />
									<button class="secondary small">bezahlt</button>
								</form>
							{:else}
								<span class="badge">offen</span>
							{/if}
						</td>
						<td class="num">{days(r) ?? ''}</td>
						<td class="num">{r.hours === null ? '' : formatHours(r.hours)}</td>
						<td class="num" class:capped={unbilled(r) > 0}>
							{#if r.tracked !== null}
								{formatHours(r.tracked)}
								{#if unbilled(r) > 0}<small title="Erfasst, aber nicht abgerechnet">
										+{formatHours(unbilled(r))}
									</small>{/if}
							{/if}
						</td>
						<td class="num">{formatEuro(r.amount)}</td>
						<td class="num">
							{#if r.source === 'booking'}
								<form method="POST" action="?/delete" use:enhance>
									<input type="hidden" name="id" value={r.id} />
									<button class="danger small" aria-label="Löschen">×</button>
								</form>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p class="muted">Keine Rechnungen in diesem Zeitraum.</p>
{/if}

<h2>Ausgaben</h2>
{#if expenses.length}
	<div class="card table-wrap">
		<table>
			<thead><tr><th>Bezahlt</th><th>Was</th><th class="num">Betrag</th><th></th></tr></thead>
			<tbody>
				{#each expenses as r (r.key)}
					<tr>
						<td class="nowrap">{r.bookedOn ? formatDay(r.bookedOn) : ''}</td>
						<td>{r.description}</td>
						<td class="num">{formatEuro(r.amount)}</td>
						<td class="num">
							<form method="POST" action="?/delete" use:enhance>
								<input type="hidden" name="id" value={r.id} />
								<button class="danger small" aria-label="Löschen">×</button>
							</form>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{:else}
	<p class="muted">Keine Ausgaben in diesem Zeitraum.</p>
{/if}

<h2>Buchung erfassen</h2>
<form class="card add" method="POST" action="?/add" use:enhance>
	<label>
		Art
		<select name="kind" bind:value={kind}>
			<option value="income">Rechnung</option>
			<option value="expense">Ausgabe</option>
		</select>
	</label>
	{#if kind === 'income'}
		<label>
			Kunde
			<select name="clientId">
				{#each data.clients as client (client.id)}
					<option value={client.id}>{client.name}</option>
				{/each}
			</select>
		</label>
		<label>Leistungsmonat <input name="period" type="month" /></label>
		<label>Stunden <input name="hours" inputmode="decimal" /></label>
		<label>Gestellt am <input name="sentOn" type="date" value={data.today} required /></label>
	{/if}
	<label>
		Bezahlt am
		<input name="bookedOn" type="date" required={kind === 'expense'} />
	</label>
	<label>Betrag (€) <input name="amount" inputmode="decimal" required /></label>
	<label class="what">
		Beschreibung
		<input
			name="description"
			placeholder={kind === 'income' ? 'leer: Kunde und Monat' : 'z. B. Versicherung'}
			required={kind === 'expense'}
		/>
	</label>
	<button>Erfassen</button>
	{#if form?.problem}<p class="error what">{form.problem}</p>{/if}
</form>

<h2>Jahre</h2>
<div class="card table-wrap">
	<table>
		<thead>
			<tr>
				<th>Jahr</th><th class="num">Einnahmen</th><th class="num">Ausgaben</th>
				<th class="num">Saldo</th><th class="num">Std. abgerechnet</th><th class="num">Erfasst</th>
			</tr>
		</thead>
		<tbody>
			{#each data.years as y (y.year)}
				<tr>
					<td><a href="?year={y.year}">{y.year}</a></td>
					<td class="num">{formatEuro(y.income)}</td>
					<td class="num">{formatEuro(y.expenses)}</td>
					<td class="num">{formatEuro(y.income + y.expenses)}</td>
					<td class="num">{formatHours(y.hours)}</td>
					<td class="num">{formatHours(y.tracked)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 1rem;
	}
	.head h1 {
		margin: 0;
	}
	.head select {
		width: auto;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
		gap: 0.75rem;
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
	.tile strong {
		font-size: 1.25rem;
	}
	.nowrap {
		white-space: nowrap;
	}
	.capped small {
		color: var(--warn);
		margin-left: 0.25rem;
	}
	.inline {
		display: flex;
		gap: 0.35rem;
	}
	.inline input {
		width: auto;
	}
	.small {
		padding: 0.1rem 0.5rem;
	}
	.add {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
		gap: 0.75rem;
		align-items: end;
	}
	.what {
		grid-column: 1 / -1;
	}
</style>
