<script lang="ts">
	import { enhance } from '$app/forms';
	import BankChoice from '#lib/components/BankChoice.svelte';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import { formatDay, formatMonth, monthOf } from '#lib/days.ts';
	import { resolveItems, TAX_LABELS, TAXES, totals, type Item, type Tax } from '#lib/invoice.ts';
	import { formatEuro, formatHours, parseAmount } from '#lib/money.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const invoice = $derived(data.invoice);
	const draft = $derived(invoice.status === 'draft');
	const hours = $derived(data.time.reduce((sum, e) => sum + e.hours, 0));

	/** Rows as typed: amounts stay text until saved, so "57,75" can be entered as it reads */
	type Row = Omit<Item, 'quantity' | 'price'> & { quantity: string; price: string };
	const de = (n: number) => String(n).replace('.', ',');
	const toRows = (items: Item[]): Row[] =>
		items.map((i) => ({
			...i,
			detail: i.detail ?? '',
			quantity: de(i.quantity),
			price: de(i.price)
		}));

	// svelte-ignore state_referenced_locally
	let rows = $state<Row[]>(toRows(data.invoice.items));
	// svelte-ignore state_referenced_locally
	let tax = $state<Tax>(data.invoice.tax);
	// svelte-ignore state_referenced_locally
	let vatRate = $state(de(data.invoice.vatRate));

	// After a save the server's version of the rows wins, e.g. with empty rows dropped
	$effect.pre(() => {
		rows = toRows(data.invoice.items);
		tax = data.invoice.tax;
		vatRate = de(data.invoice.vatRate);
	});

	const items = $derived(
		rows.map((r) => ({
			...r,
			detail: r.detail || undefined,
			quantity: parseAmount(r.quantity) ?? 0,
			price: parseAmount(r.price) ?? 0
		}))
	);
	const sums = $derived(totals(resolveItems(items, hours), tax, parseAmount(vatRate) ?? 0));

	const addRow = (fromTime = false) =>
		rows.push({
			description: fromTime ? 'Softwareentwicklung' : '',
			detail: '',
			quantity: fromTime ? '0' : '1',
			unit: fromTime ? 'Std.' : 'Pauschale',
			price: fromTime && data.client.hourlyRate ? de(data.client.hourlyRate) : '',
			fromTime: fromTime || undefined
		});

	const titleHint = $derived(
		invoice.periodFrom ? `Rechnung ${formatMonth(monthOf(invoice.periodFrom))}` : 'Rechnung'
	);
	const overdue = $derived(invoice.status === 'issued' && data.due < data.today);
	const keep =
		() =>
		({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
			update({ reset: false });
</script>

<div class="head">
	<div>
		<a class="muted back" href="/invoices">← Rechnungen</a>
		<h1>
			{invoice.number ? `Rechnung ${invoice.number}` : 'Rechnungsentwurf'}
			<StatusBadge status={invoice.status} {overdue} />
		</h1>
		<p class="muted">
			<a href="/clients/{data.client.id}">{data.client.name}</a> · Kundennr. {data.client.number}
		</p>
	</div>
	<div class="amount">{formatEuro(draft ? sums.gross : invoice.gross)}</div>
</div>

<div class="layout">
	<section>
		{#if draft}
			<form id="draft" class="card" method="POST" action="?/save" use:enhance={keep}>
				<div class="fields">
					<label
						>Rechnungsdatum <input type="date" name="date" value={invoice.date} required /></label
					>
					<label
						>Leistung von <input
							type="date"
							name="periodFrom"
							value={invoice.periodFrom ?? ''}
						/></label
					>
					<label
						>Leistung bis <input
							type="date"
							name="periodTo"
							value={invoice.periodTo ?? ''}
						/></label
					>
				</div>
				<label class="wide">
					Titel
					<input name="title" value={invoice.title ?? ''} placeholder={titleHint} />
				</label>

				<h2>Positionen</h2>
				<div class="items">
					{#each rows as row, i (i)}
						<div class="item">
							<div class="item-text">
								<input
									bind:value={row.description}
									placeholder="Beschreibung"
									aria-label="Beschreibung"
								/>
								<input
									bind:value={row.detail}
									placeholder="Zweite Zeile, z. B. Monat 1 von 24"
									aria-label="Zweite Zeile"
									class="detail"
								/>
								<label class="inline small muted">
									<input type="checkbox" bind:checked={row.fromTime} /> Menge = erfasste Stunden im Zeitraum
								</label>
							</div>
							<label class="small">
								Menge
								{#if row.fromTime}
									<input value={formatHours(hours)} disabled />
								{:else}
									<input bind:value={row.quantity} inputmode="decimal" />
								{/if}
							</label>
							<label class="small">Einheit <input bind:value={row.unit} /></label>
							<label class="small"
								>Preis (€) <input bind:value={row.price} inputmode="decimal" /></label
							>
							<div class="num line-total">
								{formatEuro(resolveItems([items[i]], hours)[0].quantity * items[i].price)}
							</div>
							<button
								type="button"
								class="danger remove"
								onclick={() => rows.splice(i, 1)}
								aria-label="Position entfernen">×</button
							>
						</div>
					{/each}
				</div>
				<div class="actions">
					<button type="button" class="secondary" onclick={() => addRow()}>+ Position</button>
					<button type="button" class="secondary" onclick={() => addRow(true)}>+ Stunden</button>
				</div>
				<input type="hidden" name="items" value={JSON.stringify(items)} />

				<dl class="sums">
					<dt>Netto</dt>
					<dd>{formatEuro(sums.net)}</dd>
					{#if tax === 'vat'}<dt>USt {vatRate} %</dt>
						<dd>{formatEuro(sums.vat)}</dd>{/if}
					<dt><strong>Gesamt</strong></dt>
					<dd><strong>{formatEuro(sums.gross)}</strong></dd>
				</dl>

				<h2>Steuer und Zahlung</h2>
				<div class="fields">
					<label>
						Umsatzsteuer
						<select name="tax" bind:value={tax}>
							{#each TAXES as t (t)}<option value={t}>{TAX_LABELS[t]}</option>{/each}
						</select>
					</label>
					{#if tax === 'vat'}
						<label
							>Steuersatz (%) <input
								name="vatRate"
								bind:value={vatRate}
								inputmode="decimal"
							/></label
						>
					{:else}
						<input type="hidden" name="vatRate" value={vatRate} />
					{/if}
					<label
						>Zahlungsziel (Tage) <input
							type="number"
							min="0"
							name="dueDays"
							value={invoice.dueDays}
						/></label
					>
				</div>
				<label class="inline wide">
					<input type="checkbox" name="attachTimesheet" checked={invoice.attachTimesheet} />
					Tätigkeitsnachweis anhängen (wenn Stunden abgerechnet werden)
				</label>
				<BankChoice banks={data.banks} selection={invoice.banks} />

				<details>
					<summary>Texte anpassen</summary>
					<label class="wide">
						Einleitung
						<textarea
							name="intro"
							rows="3"
							placeholder="Sehr geehrte Damen und Herren, hiermit stelle ich Ihnen folgende Leistungen in Rechnung:"
							>{invoice.intro ?? ''}</textarea
						>
					</label>
					<label class="wide">
						Hinweis unter den Summen
						<textarea name="note" rows="2">{invoice.note ?? ''}</textarea>
					</label>
				</details>

				{#if data.time.length}
					<h2>Erfasste Stunden im Zeitraum</h2>
					<p class="muted small">
						{formatHours(hours)} Std. in {data.time.length} Einträgen. Nach Änderung des Zeitraums speichern,
						damit sie neu gezählt werden.
					</p>
				{/if}

				{#if form?.problem}<p class="error">{form.problem}</p>{/if}
				<div class="actions">
					<button>Speichern</button>
					<button
						class="secondary"
						formaction="?/issue"
						onclick={(e) => {
							if (
								!confirm(
									'Rechnung ausstellen? Sie bekommt die nächste Nummer und lässt sich danach nicht mehr ändern.'
								)
							)
								e.preventDefault();
						}}>Ausstellen</button
					>
					<button
						class="danger"
						formaction="?/delete"
						formnovalidate
						onclick={(e) => {
							if (!confirm('Entwurf löschen?')) e.preventDefault();
						}}>Löschen</button
					>
					{#if form?.saved}<span class="muted saved">Gespeichert.</span>{/if}
				</div>
			</form>
		{:else}
			<div class="card">
				<dl class="facts">
					<dt>Rechnungsdatum</dt>
					<dd>{formatDay(invoice.date)}</dd>
					{#if invoice.periodFrom && invoice.periodTo}
						<dt>Leistungszeitraum</dt>
						<dd>{formatDay(invoice.periodFrom)} – {formatDay(invoice.periodTo)}</dd>
					{/if}
					<dt>Fällig</dt>
					<dd>{formatDay(data.due)}</dd>
					<dt>Netto</dt>
					<dd>{formatEuro(invoice.net)}</dd>
					<dt>Gesamt</dt>
					<dd><strong>{formatEuro(invoice.gross)}</strong></dd>
					{#if invoice.paidOn}<dt>Bezahlt am</dt>
						<dd>{formatDay(invoice.paidOn)}</dd>{/if}
				</dl>

				{#if form?.issued}<p class="ok">Ausgestellt. Das PDF ist gespeichert und bleibt so.</p>{/if}

				<div class="actions">
					<a class="button" href="/invoices/{invoice.id}/pdf?download">PDF herunterladen</a>
					{#if invoice.status === 'issued'}
						<form method="POST" action="?/paid" class="paid" use:enhance>
							<input type="date" name="paidOn" value={data.today} aria-label="Bezahlt am" />
							<button class="secondary">Als bezahlt markieren</button>
						</form>
					{:else if invoice.status === 'paid'}
						<form method="POST" action="?/unpaid" use:enhance>
							<button class="secondary">Doch nicht bezahlt</button>
						</form>
					{/if}
					<form method="POST" action="?/duplicate">
						<button class="secondary" title="Neuer Entwurf mit Folgezeitraum"
							>Für Folgemonat kopieren</button
						>
					</form>
					{#if invoice.status === 'issued'}
						<form
							method="POST"
							action="?/cancel"
							use:enhance={({ cancel }) => {
								if (
									!confirm(
										'Rechnung stornieren? Die Nummer bleibt vergeben, abgerechnete Stunden werden wieder frei.'
									)
								)
									cancel();
							}}
						>
							<button class="danger">Stornieren</button>
						</form>
					{/if}
				</div>
			</div>
		{/if}
	</section>

	<section class="preview">
		{#key data.version}
			<iframe title="PDF-Vorschau" src="/invoices/{invoice.id}/pdf?v={data.version}#view=FitH"
			></iframe>
		{/key}
		{#if draft}<p class="muted small">Vorschau des gespeicherten Stands.</p>{/if}
	</section>
</div>

<style>
	.head {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: 1rem;
		margin-bottom: 1rem;
	}
	.head h1 {
		margin: 0.25rem 0 0.2rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		flex-wrap: wrap;
	}
	.head p {
		margin: 0;
	}
	.back {
		text-decoration: none;
		font-size: 0.85rem;
	}
	.amount {
		font-size: 1.6rem;
		font-weight: 700;
		white-space: nowrap;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
		gap: 1.25rem;
		align-items: start;
	}
	@media (max-width: 64rem) {
		.layout {
			grid-template-columns: 1fr;
		}
	}
	.preview {
		position: sticky;
		top: 1rem;
	}
	iframe {
		width: 100%;
		aspect-ratio: 210 / 297;
		border: 1px solid var(--line);
		border-radius: 10px;
		background: #fff;
	}
	.wide {
		margin-top: 0.85rem;
	}
	.small {
		font-size: 0.8rem;
	}
	.items {
		display: grid;
		gap: 0.75rem;
	}
	.item {
		display: grid;
		grid-template-columns: 5rem 5.5rem 6.5rem 1fr auto;
		gap: 0.5rem;
		align-items: end;
		padding-bottom: 0.75rem;
		border-bottom: 1px solid var(--line);
	}
	.item-text {
		grid-column: 1 / -1;
		display: grid;
		gap: 0.35rem;
	}
	.detail {
		font-size: 0.85rem;
	}
	.line-total {
		padding-bottom: 0.4rem;
		font-weight: 600;
	}
	.remove {
		padding: 0.35rem 0.6rem;
	}
	.sums,
	.facts {
		display: grid;
		grid-template-columns: auto auto;
		gap: 0.3rem 1.5rem;
		margin: 1rem 0 0;
	}
	.sums {
		justify-content: end;
	}
	.facts {
		justify-content: start;
		margin: 0;
	}
	dt {
		color: var(--muted);
	}
	.sums dd {
		text-align: right;
	}
	dd {
		margin: 0;
	}
	details {
		margin-top: 1rem;
	}
	summary {
		cursor: pointer;
		color: var(--accent);
	}
	.paid {
		display: flex;
		gap: 0.5rem;
	}
	.paid input {
		width: auto;
	}
	.saved {
		align-self: center;
	}
	.ok {
		color: var(--ok);
	}
</style>
